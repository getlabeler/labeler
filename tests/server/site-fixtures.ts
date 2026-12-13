import type http from 'node:http';

/**
 * Server-side parts of the realistic site fixtures (tests/mock-sites/site-*), one per site
 * surveyed in the workspace `tasks/site-data/` files. Each fixture copies the real site's
 * shapes (cookie names, encodings and attributes, storage keys, head meta, title format,
 * URL layout), always with obvious placeholder values.
 *
 * The mocks run on plain HTTP, so cookies that are `Secure` (and `SameSite=None`) on the
 * real site are set without `Secure` and with `SameSite=Lax` here: browsers reject a Secure
 * cookie from an insecure origin. `__Secure-` cookies are left out for the same reason.
 *
 * Test controls are query parameters (as on the cloud console mock): `as=<id>` signs in as
 * that account, `signout=1` signs out. Without them an existing cookie is kept.
 */

export type PageHeaders = Record<string, string | string[]>;

export function requestCookies(req: http.IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie ?? '').split(/;\s*/)) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const name = eq === -1 ? part : part.slice(0, eq);
    out[name] = eq === -1 ? '' : part.slice(eq + 1);
  }
  return out;
}

/** Escapes text for an HTML attribute value or text node. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const DAY = 24 * 60 * 60;

function cookie(name: string, value: string, opts: { maxAge?: number; httpOnly?: boolean } = {}): string {
  const parts = [`${name}=${value}`, 'Path=/'];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly) parts.push('HttpOnly');
  parts.push('SameSite=Lax');
  return parts.join('; ');
}

const clear = (name: string) => `${name}=; Path=/; Max-Age=0; SameSite=Lax`;

/**
 * Sets the identity cookie from `?as=` / `?signout=1`, or a default when the browser has
 * none. `extra` adds the site's other cookies (decoys, HttpOnly session) when signed in.
 */
function identityCookies(
  req: http.IncomingMessage,
  url: URL,
  spec: {
    name: string;
    encode: (id: string) => string;
    defaultId: string;
    maxAge: number;
    session: string;
    decoys: string[];
    signedOutDecoys?: string[];
  },
): PageHeaders {
  const jar = requestCookies(req);
  const cookies: string[] = [];
  const as = url.searchParams.get('as');
  if (url.searchParams.get('signout') === '1') {
    cookies.push(clear(spec.name), clear(spec.session));
    cookies.push(...(spec.signedOutDecoys ?? []));
  } else {
    if (as || !(spec.name in jar)) {
      cookies.push(cookie(spec.name, spec.encode(as || spec.defaultId), { maxAge: spec.maxAge }));
    }
    // The session cookie: HttpOnly, so neither the page nor the extension can read it.
    cookies.push(cookie(spec.session, 'PLACEHOLDER-SESSION-0000000000000000', { maxAge: spec.maxAge, httpOnly: true }));
    cookies.push(...spec.decoys);
  }
  return { 'Set-Cookie': cookies, 'Cache-Control': 'no-store' };
}

// --- X (x.com) -------------------------------------------------------------------------------

export const X_DEFAULT_ID = '1234567890123456789';

export function xPageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  return identityCookies(req, url, {
    name: 'twid',
    // Exactly like X: "u=<id>", URL-encoded in the cookie.
    encode: (id) => `u%3D${id}`,
    defaultId: X_DEFAULT_ID,
    maxAge: 365 * DAY,
    session: 'auth_token',
    decoys: [
      // CSRF token shape (160 hex-like chars): a decoy the rule must never read.
      cookie('ct0', 'deadbeef'.repeat(20), { maxAge: 365 * DAY }),
      cookie('gt', '1111111111111111111', { maxAge: DAY }),
      cookie('guest_id', 'v1%3A170000000000000000', { maxAge: 365 * DAY }),
      cookie('guest_id_ads', 'v1%3A170000000000000000', { maxAge: 365 * DAY }),
      cookie('guest_id_marketing', 'v1%3A170000000000000000', { maxAge: 365 * DAY }),
      cookie('personalization_id', '"v1_PLACEHOLDER000000000000=="', { maxAge: 365 * DAY }),
      cookie('lang', 'en'),
    ],
    signedOutDecoys: [cookie('lang', 'en')],
  });
}

// --- Facebook -------------------------------------------------------------------------------

export function facebookPageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  return identityCookies(req, url, {
    name: 'c_user',
    encode: (id) => id,
    defaultId: '1000000001',
    maxAge: 365 * DAY,
    session: 'xs',
    decoys: [
      cookie('presence', 'C%7B%22t3%22%3A%5B%5D%2C%22utc3%22%3A1700000000000%2C%22v%22%3A1%7D'),
      cookie('wd', '1280x720', { maxAge: 7 * DAY }),
    ],
  });
}

// --- Instagram ------------------------------------------------------------------------------

export function instagramPageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  return identityCookies(req, url, {
    name: 'ds_user_id',
    encode: (id) => id,
    defaultId: '10000001',
    maxAge: 90 * DAY,
    session: 'sessionid',
    decoys: [
      cookie('csrftoken', 'PLACEHOLDERcsrftoken00000000000', { maxAge: 365 * DAY }),
      cookie('wd', '1280x720', { maxAge: 7 * DAY }),
    ],
  });
}

// --- Reddit (the account is in localStorage; the page script sets it) -----------------------

export function redditPageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  const signout = url.searchParams.get('signout') === '1';
  const cookies = [
    // CSRF token: readable on the real site, a decoy here.
    cookie('csrf_token', 'PLACEHOLDERcsrf0000000000000000'),
    cookie('loid', '000000000000000000.PLACEHOLDER', { maxAge: 365 * DAY }),
    cookie('edgebucket', 'PLACEHOLDER', { maxAge: 365 * DAY }),
    signout ? clear('reddit_session') : cookie('reddit_session', 'PLACEHOLDER-SESSION', { maxAge: 180 * DAY, httpOnly: true }),
  ];
  return { 'Set-Cookie': cookies, 'Cache-Control': 'no-store' };
}

// --- Stripe dashboard -----------------------------------------------------------------------

export const STRIPE_DEFAULT_ACCOUNT = 'acct_1AAAAAAAAAAAAAAA';

export function stripePageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  const jar = requestCookies(req);
  const merchant = url.searchParams.get('merchant');
  const cookies: string[] = [];
  if (merchant || !('merchant' in jar)) {
    cookies.push(cookie('merchant', merchant || STRIPE_DEFAULT_ACCOUNT, { maxAge: 365 * DAY }));
  }
  if (!('user' in jar)) cookies.push(cookie('user', 'usr_AAAAAAAAAAAAAA', { maxAge: 365 * DAY }));
  cookies.push(
    cookie('locale', 'en-us', { maxAge: 365 * DAY }),
    // Session and device IDs that the real dashboard leaves readable: decoys, never used.
    cookie('site-auth', 'PLACEHOLDER-SITE-AUTH', { maxAge: DAY }),
    cookie('cid', '00000000-0000-0000-0000-000000000000', { maxAge: 365 * DAY }),
    cookie('__stripe_mid', '00000000-0000-0000-0000-000000000000', { maxAge: 365 * DAY }),
  );
  return { 'Set-Cookie': cookies, 'Cache-Control': 'no-store' };
}

// --- GitHub (head meta rendered by the server, like the real site) --------------------------

export interface GithubRepo {
  owner: string;
  name: string;
  ownerId: string;
  repoId: string;
}

/** Placeholder repos. The page script has the same table for soft navigation. */
export const GITHUB_REPOS: GithubRepo[] = [
  { owner: 'acme', name: 'payments', ownerId: '1000001', repoId: '2000001' },
  { owner: 'janedoe', name: 'dotfiles', ownerId: '1000002', repoId: '2000002' },
  { owner: 'octo-org', name: 'website', ownerId: '1000003', repoId: '2000003' },
];
const GITHUB_USER_IDS: Record<string, string> = { janedoe: '1000002', 'jane-acme': '1000004' };

/** Login: `?login=` signs in (and sets a mock cookie), `?signout=1` signs out. */
function githubLogin(req: http.IncomingMessage, url: URL): string | null {
  if (url.searchParams.get('signout') === '1') return null;
  const login = url.searchParams.get('login');
  if (login) return login;
  const jar = requestCookies(req);
  if ('mock_login' in jar) return jar.mock_login || null;
  return 'janedoe';
}

export function githubPageHeaders(req: http.IncomingMessage, url: URL): PageHeaders {
  const login = githubLogin(req, url);
  return {
    'Set-Cookie': [login ? cookie('mock_login', login) : clear('mock_login')],
    'Cache-Control': 'no-store',
  };
}

const meta = (name: string, content: string) => `<meta name="${escapeHtml(name)}" content="${escapeHtml(content)}">`;

export function githubRender(html: string, req: http.IncomingMessage, url: URL): string {
  const login = githubLogin(req, url);
  const [, owner, repo, section] = /^\/([^/]+)\/([^/]+)(?:\/([^/]+))?/.exec(url.pathname) ?? [];
  const found = GITHUB_REPOS.find((r) => r.owner === owner && r.name === repo);
  const head: string[] = [
    // Request-scoped secrets: decoys that a rule must never read.
    meta('request-id', 'PLACEHOLDER:0000:000000:000000:00000000'),
    meta('html-safe-nonce', '0'.repeat(64)),
    meta('visitor-payload', 'PLACEHOLDER-VISITOR-PAYLOAD'),
    meta('visitor-hmac', 'f'.repeat(64)),
    meta('fetch-nonce', 'v2:PLACEHOLDER-NONCE'),
    meta('hostname', 'github.com'),
  ];
  if (login) {
    head.push(
      meta('user-login', login),
      meta('octolytics-actor-login', login),
      meta('octolytics-actor-id', GITHUB_USER_IDS[login] ?? '1000099'),
      meta('octolytics-actor-hash', 'a'.repeat(64)),
    );
  }
  let title = 'GitHub';
  if (found) {
    const nwo = `${found.owner}/${found.name}`;
    head.push(
      meta('route-pattern', section === 'issues' ? '/:user_id/:repository/issues(.:format)' : '/$owner/$repo/'),
      meta('current-repo-nwo', nwo),
      meta('octolytics-dimension-user_login', found.owner),
      meta('octolytics-dimension-user_id', found.ownerId),
      meta('octolytics-dimension-repository_nwo', nwo),
      meta('octolytics-dimension-repository_id', found.repoId),
    );
    title = section === 'issues' ? `Issues · ${nwo}` : `${nwo}: Placeholder repository`;
  } else {
    head.push(meta('route-pattern', '/'), '<meta property="og:site_name" content="GitHub">');
  }
  return html.replace('<!--SSR:HEAD-->', head.join('\n  ')).replace('<!--SSR:TITLE-->', escapeHtml(title));
}

// --- Google accounts (Gmail, Drive, Docs and a page without the tag) ------------------------

/** `?as=<email>` chooses the signed-in account, `?as=none` renders no tag. */
export function googleRender(html: string, req: http.IncomingMessage, url: URL): string {
  const host = (req.headers.host ?? '').split(':')[0].toLowerCase();
  const as = url.searchParams.get('as') ?? 'dev@acme.com';
  const app = host.startsWith('mail.') ? 'gmail' : host.startsWith('drive.') ? 'drive' : host.startsWith('docs.') ? 'docs' : 'search';
  const head: string[] = [];
  // The public search page has no signed-in account tag.
  if (as !== 'none' && app !== 'search') head.push(meta('og-profile-acct', as));
  const titles: Record<string, string> = {
    gmail: `Inbox (3) - ${as} - Gmail`,
    drive: 'My Drive - Google Drive',
    docs: 'Google Docs',
    search: 'Google',
  };
  return html
    .replace('<!--SSR:HEAD-->', head.join('\n  '))
    .replace('<!--SSR:TITLE-->', escapeHtml(titles[app]))
    .split('<!--SSR:APP-->')
    .join(app);
}

// --- AWS console (extends the cloud console mock) -------------------------------------------

export interface AwsIdentity {
  arn: string;
  alias: string;
  username: string;
  signinType: string;
}

const AWS_SERVICES: Record<string, { key: string; label: string; page: string; global?: boolean }> = {
  ec2: { key: 'ec2', label: 'EC2', page: 'Dashboard' },
  iam: { key: 'iam-console', label: 'IAM', page: 'Dashboard', global: true },
};

/** Region from the regional host (`<region>.console…`), then `?region=`, then us-east-1. */
export function awsRegion(req: http.IncomingMessage, url: URL): string {
  const host = (req.headers.host ?? '').split(':')[0].toLowerCase();
  const fromHost = /^([a-z]{2}(?:-[a-z]+)+-\d)\.console\./.exec(host)?.[1];
  return fromHost || url.searchParams.get('region') || 'us-east-1';
}

/**
 * Renders the head meta the real console has: `awsc-session-data` as compact JSON with the
 * real key order (`?pretty=1` adds whitespace), `awsc-mezz-region`, `awsc-mezz-service`, and the
 * decoys `tb-data` (CSRF token) and `tbt-data` (telemetry token). Signed out, there is no
 * session data. The title is `<Page> | <Service> | <region>` (`Global` for global services).
 */
export function awsRender(html: string, url: URL, region: string, identity: AwsIdentity | null): string {
  const service = AWS_SERVICES[url.pathname.split('/')[1] ?? ''] ?? { key: 'home', label: 'Console Home', page: 'Console Home' };
  const head: string[] = [];
  if (identity) {
    const accountId = /^arn:aws[\w-]*:[^:]*::(\d{12}):/.exec(identity.arn)?.[1] ?? '';
    const session = {
      infrastructureRegion: region,
      accountId,
      sessionARN: identity.arn,
      sessionId: 'PLACEHOLDER-SESSION-ID',
      identityToken: 'PLACEHOLDER-IDENTITY-TOKEN',
      prismModeEnabled: false,
      dualstackEnabledDomain: false,
      displayName: identity.username,
      accountAlias: identity.alias,
    };
    const json = url.searchParams.get('pretty') === '1' ? JSON.stringify(session, null, 2) : JSON.stringify(session);
    head.push(meta('awsc-session-data', json));
  }
  head.push(
    meta('awsc-mezz-region', region),
    meta('awsc-mezz-service', service.key),
    meta('tb-data', JSON.stringify({ csrfToken: 'PLACEHOLDER-CSRF-TOKEN', browserCredsFullPath: '/tb/creds', endpoints: {} })),
    meta('tbt-data', JSON.stringify({ telemetryToken: 'PLACEHOLDER-TELEMETRY-TOKEN' })),
  );
  const title = `${service.page} | ${service.label} | ${service.global ? 'Global' : region}`;
  return html.replace('<!--SSR:HEAD-->', head.join('\n  ')).replace('<!--SSR:TITLE-->', escapeHtml(title));
}
