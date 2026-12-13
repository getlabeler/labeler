import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  awsRegion,
  awsRender,
  facebookPageHeaders,
  githubPageHeaders,
  githubRender,
  googleRender,
  instagramPageHeaders,
  redditPageHeaders,
  stripePageHeaders,
  xPageHeaders,
  type AwsIdentity,
} from './site-fixtures';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOCK_ROOT = path.resolve(__dirname, '../mock-sites');

interface SiteConfig {
  name: string;
  port: number;
  dir: string;
  domains: string[];
  spaFallback?: boolean;
  /** Extra response headers for a page (HTML) response, e.g. Set-Cookie. */
  pageHeaders?: (req: http.IncomingMessage, url: URL) => Record<string, string | string[]>;
  /** Rewrites an HTML page before it is sent (server-rendered head meta and title). */
  render?: (html: string, req: http.IncomingMessage, url: URL) => string;
}

const BASE_PORT = Number(process.env.MOCK_BASE_PORT || 4100);

/**
 * Cloud console mock: the server sets the signed-in identity the way a cloud console does.
 *   console-session   random value, HttpOnly (the page and the extension cannot read it)
 *   console-userInfo  URL-encoded JSON {"arn","alias","username","signinType"}, readable
 * Query parameters (all optional):
 *   account=<12 digits>      sign in to that account (default 123456789012)
 *   role=user|assumed-role   IAM user ARN (default) or assumed-role ARN
 *   arn=<raw>                use this ARN as it is (for non-matching patterns)
 *   signout=1                clear console-userInfo
 * Without account, role or arn, an existing console-userInfo cookie is kept, so a reload
 * keeps a client-side account switch. Without one, the default account is signed in.
 */
export const CONSOLE_DEFAULT_ACCOUNT = '123456789012';
const CONSOLE_ALIASES: Record<string, string> = { '123456789012': 'acme-dev', '999988887777': 'acme-prod' };

export function consoleUserInfo(account: string, role: string, rawArn?: string | null) {
  const username = 'dev-admin';
  const arn =
    rawArn ??
    (role === 'assumed-role'
      ? `arn:aws:sts::${account}:assumed-role/Admin/${username}`
      : `arn:aws:iam::${account}:user/${username}`);
  return { arn, alias: CONSOLE_ALIASES[account] ?? `acct-${account}`, username, signinType: 'PUBLIC' };
}

/**
 * The identity that a console page response signs in, or null when signed out. Without
 * account, role or arn an existing console-userInfo cookie is kept.
 */
function consoleIdentity(req: http.IncomingMessage, url: URL): { info: AwsIdentity | null; setCookie: boolean } {
  const params = url.searchParams;
  if (params.get('signout') === '1') return { info: null, setCookie: true };
  const existing = /(?:^|;\s*)console-userInfo=([^;]*)/.exec(req.headers.cookie ?? '')?.[1];
  if (params.has('account') || params.has('role') || params.has('arn') || existing === undefined) {
    const info = consoleUserInfo(
      params.get('account') || CONSOLE_DEFAULT_ACCOUNT,
      params.get('role') || 'user',
      params.get('arn'),
    );
    return { info, setCookie: true };
  }
  try {
    return { info: existing ? (JSON.parse(decodeURIComponent(existing)) as AwsIdentity) : null, setCookie: false };
  } catch {
    return { info: null, setCookie: false };
  }
}

function consolePageHeaders(req: http.IncomingMessage, url: URL): Record<string, string | string[]> {
  const cookies = [`console-session=${crypto.randomUUID().replace(/-/g, '')}; Path=/; HttpOnly; SameSite=Lax`];
  const { info, setCookie } = consoleIdentity(req, url);
  if (setCookie) {
    cookies.push(
      info
        ? `console-userInfo=${encodeURIComponent(JSON.stringify(info))}; Path=/; SameSite=Lax`
        : 'console-userInfo=; Path=/; Max-Age=0; SameSite=Lax',
    );
  }
  return { 'Set-Cookie': cookies, 'Cache-Control': 'no-store' };
}

/** AWS-shaped head meta and title for the cloud console (tests/e2e/site-aws.spec.ts). */
function consoleRender(html: string, req: http.IncomingMessage, url: URL): string {
  return awsRender(html, url, awsRegion(req, url), consoleIdentity(req, url).info);
}

const SITES: SiteConfig[] = [
  {
    name: 'Vanilla MPA',
    port: BASE_PORT + 1,
    dir: path.join(MOCK_ROOT, 'vanilla-mpa'),
    domains: [
      'app.labeler.test',
      'mpa.labeler.test',
      'acme.test',
      'prod.acme.test',
      'staging.acme.test',
      // Subdomain environments worked example (tests/e2e/subdomain-environments.spec.ts).
      'labeler.test',
      'dev.labeler.test',
      'www.labeler.test',
      'admin.labeler.test',
      // Deep subdomains under an unlisted TLD (tests/e2e/content-bundle.spec.ts): psl dropped all
      // but one label here, so SUBDOMAIN_2 was empty.
      'api.eu.app.labeler.test',
    ],
  },
  {
    name: 'React SPA',
    port: BASE_PORT + 2,
    dir: path.join(MOCK_ROOT, 'react-spa'),
    domains: ['spa.labeler.test', 'portal.labeler.test', 'cloud.labeler.test', 'cloud.test'],
    spaFallback: true,
  },
  {
    name: 'State Mutator Lab',
    port: BASE_PORT + 3,
    dir: path.join(MOCK_ROOT, 'state-mutator'),
    domains: ['state.labeler.test', 'mutator.labeler.test'],
  },
  {
    name: 'CSS Stress Lab',
    port: BASE_PORT + 4,
    dir: path.join(MOCK_ROOT, 'css-stress-test'),
    domains: ['stress.labeler.test', 'css.labeler.test'],
  },
  {
    name: 'Cloud Console',
    port: BASE_PORT + 5,
    dir: path.join(MOCK_ROOT, 'cloud-console'),
    domains: ['console.labeler.test'],
    // AWS paths such as /ec2/home serve the same page.
    spaFallback: true,
    pageHeaders: consolePageHeaders,
    render: consoleRender,
  },
  // Realistic site fixtures, one per site in the workspace `tasks/site-data/` survey
  // (tests/e2e/site-*.spec.ts). Server parts are in ./site-fixtures.ts.
  {
    name: 'X (site fixture)',
    port: BASE_PORT + 6,
    dir: path.join(MOCK_ROOT, 'site-x'),
    domains: ['x.labeler.test'],
    spaFallback: true,
    pageHeaders: xPageHeaders,
  },
  {
    name: 'Google Cloud console (site fixture)',
    port: BASE_PORT + 7,
    dir: path.join(MOCK_ROOT, 'site-gcp'),
    domains: ['gcp.labeler.test'],
    spaFallback: true,
  },
  {
    name: 'Google apps (site fixture)',
    port: BASE_PORT + 8,
    dir: path.join(MOCK_ROOT, 'site-google'),
    domains: ['google.labeler.test', 'mail.google.labeler.test', 'drive.google.labeler.test', 'docs.google.labeler.test'],
    spaFallback: true,
    render: googleRender,
  },
  {
    name: 'Cloudflare dashboard (site fixture)',
    port: BASE_PORT + 9,
    dir: path.join(MOCK_ROOT, 'site-cloudflare'),
    domains: ['dash.labeler.test'],
    spaFallback: true,
  },
  {
    name: 'GitHub (site fixture)',
    port: BASE_PORT + 10,
    dir: path.join(MOCK_ROOT, 'site-github'),
    domains: ['github.labeler.test'],
    spaFallback: true,
    pageHeaders: githubPageHeaders,
    render: githubRender,
  },
  {
    name: 'Facebook (site fixture)',
    port: BASE_PORT + 11,
    dir: path.join(MOCK_ROOT, 'site-facebook'),
    domains: ['facebook.labeler.test', 'www.facebook.labeler.test'],
    spaFallback: true,
    pageHeaders: facebookPageHeaders,
  },
  {
    name: 'Instagram (site fixture)',
    port: BASE_PORT + 12,
    dir: path.join(MOCK_ROOT, 'site-instagram'),
    domains: ['instagram.labeler.test', 'www.instagram.labeler.test'],
    spaFallback: true,
    pageHeaders: instagramPageHeaders,
  },
  {
    name: 'YouTube Studio (site fixture)',
    port: BASE_PORT + 13,
    dir: path.join(MOCK_ROOT, 'site-youtube-studio'),
    domains: ['studio.labeler.test'],
    spaFallback: true,
  },
  {
    name: 'Reddit (site fixture)',
    port: BASE_PORT + 14,
    dir: path.join(MOCK_ROOT, 'site-reddit'),
    domains: ['reddit.labeler.test', 'www.reddit.labeler.test', 'old.reddit.labeler.test'],
    spaFallback: true,
    pageHeaders: redditPageHeaders,
  },
  {
    name: 'Azure portal (site fixture)',
    port: BASE_PORT + 15,
    dir: path.join(MOCK_ROOT, 'site-azure'),
    domains: ['azure.labeler.test'],
  },
  {
    name: 'Stripe dashboard (site fixture)',
    port: BASE_PORT + 16,
    dir: path.join(MOCK_ROOT, 'site-stripe'),
    domains: ['stripe.labeler.test'],
    spaFallback: true,
    pageHeaders: stripePageHeaders,
  },
];

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html';
    case '.js': return 'application/javascript';
    case '.css': return 'text/css';
    case '.json': return 'application/json';
    case '.png': return 'image/png';
    default: return 'text/plain';
  }
}

const ASSET_EXTENSION = /\.(?:ico|png|jpe?g|gif|svg|webp|js|mjs|css|map|json|txt|xml|woff2?)$/i;

function serveStaticFile(req: http.IncomingMessage, res: http.ServerResponse, site: SiteConfig) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let reqPath = url.pathname;

  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  let filePath = path.join(site.dir, reqPath);

  // SPA fallback, for routes only: a missing asset such as /favicon.ico stays a 404, so it
  // never runs a page's Set-Cookie logic (that would undo `?signout=1`). Routes may contain a
  // dot (a Cloudflare zone path ends in `example.com`), so only asset extensions are excluded.
  if (
    site.spaFallback &&
    !ASSET_EXTENSION.test(reqPath) &&
    (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory())
  ) {
    filePath = path.join(site.dir, 'index.html');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const mimeType = getMimeType(filePath);
    res.writeHead(200, {
      'Content-Type': mimeType,
      'Access-Control-Allow-Origin': '*',
      'X-Served-By': site.name,
      ...(mimeType === 'text/html' && site.pageHeaders ? site.pageHeaders(req, url) : {}),
    });
    if (mimeType === 'text/html' && site.render) {
      res.end(site.render(fs.readFileSync(filePath, 'utf8'), req, url));
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end(`404 Not Found: ${reqPath} (Site: ${site.name})`);
  }
}

function resolveSiteByHostname(hostname: string): SiteConfig {
  const cleanHost = hostname.split(':')[0].toLowerCase();

  for (const site of SITES) {
    if (site.domains.includes(cleanHost)) {
      return site;
    }
  }

  // Pattern matching fallbacks
  if (cleanHost.includes('console')) {
    return SITES[4]; // Cloud Console
  }
  if (cleanHost.includes('spa') || cleanHost.includes('portal') || cleanHost.includes('cloud')) {
    return SITES[1]; // React SPA
  }
  if (cleanHost.includes('state') || cleanHost.includes('mutator')) {
    return SITES[2]; // State Mutator
  }
  if (cleanHost.includes('stress') || cleanHost.includes('css')) {
    return SITES[3]; // CSS Stress Lab
  }

  // Default to Vanilla MPA
  return SITES[0];
}

function startVHostServer(port = BASE_PORT): Promise<http.Server> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const host = req.headers.host || 'app.labeler.test';
      const site = resolveSiteByHostname(host);
      serveStaticFile(req, res, site);
    });

    server.listen(port, '0.0.0.0', () => {
      console.log(`[Virtual Host Router] listening on http://0.0.0.0:${port}`);
      console.log(`  -> app.labeler.test     => Vanilla MPA (direct: :${BASE_PORT + 1})`);
      console.log(`  -> spa.labeler.test     => React SPA (direct: :${BASE_PORT + 2})`);
      console.log(`  -> state.labeler.test   => State Mutator Lab (direct: :${BASE_PORT + 3})`);
      console.log(`     seed: ?clear=1&local.<k>=<v>&session.<k>=<v>&cookie.<k>=<v>&meta.<name>=<v>&metaprop.<p>=<v>&title=<v>&delay=<ms>`);
      console.log(`  -> stress.labeler.test  => CSS Stress Lab (direct: :${BASE_PORT + 4})`);
      console.log(`  -> console.labeler.test => Cloud Console (direct: :${BASE_PORT + 5})`);
      console.log(`     sign in: ?account=<12 digits>&role=user|assumed-role&arn=<raw>&signout=1`);
      console.log(`     AWS shapes: /ec2/home, /iam/home, <region>.console.labeler.test, ?region=, ?pretty=1`);
      for (const site of SITES.slice(5)) {
        console.log(`  -> ${site.domains.join(', ')} => ${site.name} (direct: :${site.port})`);
      }
      resolve(server);
    });
  });
}

function startPortServer(site: SiteConfig): Promise<http.Server> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      serveStaticFile(req, res, site);
    });

    server.listen(site.port, '0.0.0.0', () => {
      console.log(`[Mock Server] ${site.name} listening at http://localhost:${site.port}`);
      resolve(server);
    });
  });
}

export async function startAllMockServers(basePort = BASE_PORT) {
  console.log(`Starting Labeler Mock Sites with base port ${basePort}...`);
  const vhostServer = await startVHostServer(basePort);
  const portServers = await Promise.all(SITES.map(startPortServer));
  return [vhostServer, ...portServers];
}

// If executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('mock-server.ts')) {
  startAllMockServers();
}
