import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MOCK_ROOT = path.resolve(__dirname, '../mock-sites');

interface SiteConfig {
  name: string;
  port: number;
  dir: string;
  domains: string[];
  spaFallback?: boolean;
}

const BASE_PORT = Number(process.env.MOCK_BASE_PORT || 4100);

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

function serveStaticFile(req: http.IncomingMessage, res: http.ServerResponse, site: SiteConfig) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let reqPath = url.pathname;

  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  let filePath = path.join(site.dir, reqPath);

  // SPA fallback
  if (site.spaFallback && (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory())) {
    filePath = path.join(site.dir, 'index.html');
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.writeHead(200, {
      'Content-Type': getMimeType(filePath),
      'Access-Control-Allow-Origin': '*',
      'X-Served-By': site.name,
    });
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
      console.log(`     seed: ?clear=1&local.<k>=<v>&session.<k>=<v>&cookie.<k>=<v>&delay=<ms>`);
      console.log(`  -> stress.labeler.test  => CSS Stress Lab (direct: :${BASE_PORT + 4})`);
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
