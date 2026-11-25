/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Minimal Firefox Remote Debugging Protocol (RDP) client for the e2e harness.
 *
 * Playwright's Firefox cannot open or drive moz-extension:// pages (the tab moves to the
 * extension process and Playwright loses it). The tests drive the web pages with
 * Playwright, and use this client to run code inside Labeler's own extension contexts:
 * the background page (seed storage, open the side panel page) and the side panel page
 * (read and click its UI). Protocol: each packet is `<byte length>:<JSON>`.
 */
import net from 'node:net';

type Packet = Record<string, any> & { from: string };

export class FirefoxRdp {
  private socket!: net.Socket;
  private buffer = Buffer.alloc(0);
  private waiters: Array<{ match: (p: Packet) => boolean; resolve: (p: Packet) => void }> = [];
  private seen: Packet[] = [];

  static async connect(port: number, retries = 50): Promise<FirefoxRdp> {
    for (let i = 0; ; i++) {
      try {
        const rdp = new FirefoxRdp();
        await rdp.open(port);
        return rdp;
      } catch (error) {
        if (i >= retries) throw error;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }

  private open(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = net.connect(port, '127.0.0.1');
      this.socket.once('error', reject);
      this.socket.on('data', (chunk) => this.onData(chunk));
      this.socket.once('connect', () => {
        this.waitFor((p) => p.from === 'root' && 'applicationType' in p).then(() => resolve(), reject);
      });
    });
  }

  close(): void {
    this.socket?.destroy();
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const colon = this.buffer.indexOf(':');
      if (colon < 0) return;
      const length = Number(this.buffer.subarray(0, colon).toString());
      if (this.buffer.length < colon + 1 + length) return;
      const packet = JSON.parse(this.buffer.subarray(colon + 1, colon + 1 + length).toString()) as Packet;
      this.buffer = this.buffer.subarray(colon + 1 + length);
      const index = this.waiters.findIndex((w) => w.match(packet));
      if (index >= 0) this.waiters.splice(index, 1)[0].resolve(packet);
      else this.seen.push(packet);
    }
  }

  /** Resolves with the first packet (already received or future) that matches. */
  waitFor(match: (p: Packet) => boolean, timeoutMs = 10000): Promise<Packet> {
    const index = this.seen.findIndex(match);
    if (index >= 0) return Promise.resolve(this.seen.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = {
        match,
        resolve: (p: Packet) => {
          clearTimeout(timer);
          resolve(p);
        },
      };
      const timer = setTimeout(() => {
        const index = this.waiters.indexOf(waiter);
        if (index >= 0) this.waiters.splice(index, 1);
        reject(new Error('RDP: timed out waiting for a packet'));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  /** Sends a request and resolves with the actor's reply (packets that have no `type`). */
  async request(to: string, type: string, params: Record<string, unknown> = {}): Promise<Packet> {
    const reply = this.waitFor((p) => p.from === to && (p.type === undefined || 'error' in p));
    const body = Buffer.from(JSON.stringify({ to, type, ...params }));
    this.socket.write(`${body.length}:`);
    this.socket.write(body);
    const packet = await reply;
    if (packet.error) throw new Error(`RDP ${type} -> ${to}: ${packet.error} ${packet.message ?? ''}`);
    return packet;
  }
}

/** The extension contexts (background page and extension tabs) of one add-on. */
export class FirefoxExtensionDebugger {
  private readonly rdp: FirefoxRdp;
  private readonly watcher: string;

  private constructor(rdp: FirefoxRdp, watcher: string) {
    this.rdp = rdp;
    this.watcher = watcher;
  }

  static async attach(port: number, addonId: string): Promise<FirefoxExtensionDebugger> {
    const rdp = await FirefoxRdp.connect(port);
    for (let i = 0; ; i++) {
      const { addons } = await rdp.request('root', 'listAddons');
      const addon = (addons as Packet[]).find((a) => a.id === addonId);
      if (addon) {
        const { actor: watcher } = await rdp.request(addon.actor, 'getWatcher');
        await rdp.request(watcher, 'watchTargets', { targetType: 'frame' });
        return new FirefoxExtensionDebugger(rdp, watcher);
      }
      if (i > 50) throw new Error(`Add-on ${addonId} is not installed`);
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  close(): void {
    this.rdp.close();
  }

  /** Extension contexts seen so far: URL -> console actor. */
  private readonly targets = new Map<string, string>();

  /** Console actor of the extension context whose URL matches. Waits until it exists. */
  private async consoleActor(urlMatch: (url: string) => boolean): Promise<string> {
    for (const [url, actor] of this.targets) if (urlMatch(url)) return actor;
    const event = await this.rdp.waitFor(
      (p) => p.from === this.watcher && p.type === 'target-available-form' && urlMatch(p.target?.url ?? ''),
      15000
    );
    this.targets.set(event.target.url, event.target.consoleActor);
    return event.target.consoleActor;
  }

  private evalSeq = 0;

  /** Evaluates synchronously and returns the raw string result (long strings included). */
  private async evaluateRaw(actor: string, text: string): Promise<string | null> {
    const { resultID } = await this.rdp.request(actor, 'evaluateJSAsync', { text });
    const result = await this.rdp.waitFor((p) => p.type === 'evaluationResult' && p.resultID === resultID);
    if (result.exceptionMessage) throw new Error(`Firefox extension evaluate: ${result.exceptionMessage}`);
    const value = result.result;
    if (typeof value === 'string') return value;
    if (value?.type === 'longString') {
      const { substring } = await this.rdp.request(value.actor, 'substring', { start: 0, end: value.length });
      return substring as string;
    }
    return null;
  }

  /**
   * Evaluates `expression` in the matching extension context. A promise result is
   * awaited. Returns the JSON-serialisable result.
   */
  async evaluate<T>(urlMatch: (url: string) => boolean, expression: string, timeoutMs = 10000): Promise<T> {
    const actor = await this.consoleActor(urlMatch);
    const key = `__labelerRdp${++this.evalSeq}`;
    await this.evaluateRaw(
      actor,
      `void Promise.resolve().then(() => (${expression})).then(
        (v) => { globalThis.${key} = JSON.stringify({ v: v === undefined ? null : v }); },
        (e) => { globalThis.${key} = JSON.stringify({ e: String(e) }); })`
    );
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const raw = await this.evaluateRaw(actor, `globalThis.${key} ?? ''`);
      if (raw) {
        await this.evaluateRaw(actor, `delete globalThis.${key}`);
        const { v, e } = JSON.parse(raw) as { v?: T; e?: string };
        if (e !== undefined) throw new Error(`Firefox extension evaluate: ${e}`);
        return v as T;
      }
      if (Date.now() > deadline) throw new Error(`Firefox extension evaluate timed out: ${expression}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  private pageSeq = 0;

  /** Opens an extension page in a new tab (from the background) and returns a driver for it. */
  async openPage(pagePath: string): Promise<{ evaluate<T>(expression: string): Promise<T> }> {
    const marker = `labelerRdpPage=${++this.pageSeq}`;
    const url = `${pagePath}${pagePath.includes('?') ? '&' : '?'}${marker}`;
    await this.background(`chrome.tabs.create({ url: ${JSON.stringify(url)} }).then(() => true)`);
    const match = (u: string) => u.includes(marker);
    return { evaluate: <T>(expression: string) => this.evaluate<T>(match, expression) };
  }

  /**
   * Grants `<all_urls>` the way the user does in the Firefox add-on settings. Runs in the
   * parent process (needs the `devtools.chrome.enabled` pref).
   */
  async grantHostAccessAsUser(addonId: string): Promise<void> {
    const { processDescriptor } = await this.rdp.request('root', 'getProcess', { id: 0 });
    const { process } = await this.rdp.request(processDescriptor.actor, 'getTarget');
    const id = JSON.stringify(addonId);
    const { resultID } = await this.rdp.request(process.consoleActor, 'evaluateJSAsync', {
      text: `ChromeUtils.importESModule("resource://gre/modules/ExtensionPermissions.sys.mjs").ExtensionPermissions.add(
        ${id}, { permissions: [], origins: ["<all_urls>"] }, WebExtensionPolicy.getByID(${id}).extension); "ok"`,
    });
    const result = await this.rdp.waitFor((p) => p.type === 'evaluationResult' && p.resultID === resultID);
    if (result.exceptionMessage) throw new Error(`Grant host access: ${result.exceptionMessage}`);
    // ExtensionPermissions.add is asynchronous: wait until the extension sees the grant.
    const deadline = Date.now() + 10000;
    while (!(await this.background<boolean>(`chrome.permissions.contains({ origins: ['<all_urls>'] })`))) {
      if (Date.now() > deadline) throw new Error('Grant host access: the permission was not applied');
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /** Runs code in the background page. */
  background<T>(expression: string): Promise<T> {
    return this.evaluate<T>((url) => url.includes('_generated_background_page.html'), expression);
  }
}
