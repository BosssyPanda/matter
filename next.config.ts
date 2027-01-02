import { existsSync, readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

/** The routes that read the library from disk while the site runs. */
const READERS = ['/websites/*', '/mcp', '/code/*'];
const registry = `${import.meta.dirname}/generated/registry.json`;
const pictures: string[] = existsSync(registry) ? JSON.parse(readFileSync(registry, 'utf8')).parts.map((p: { slug: string }) => `./public/lake/${p.slug}.webp`) : [];

/** The rules of the page with the parts anybody can add, and of the sealed room each of them runs in: no network, no storage, no reach to the page, no way to lead it elsewhere. */
const EVERYONE = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src https://ktdbcjzrttzpslaltafz.supabase.co; frame-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'";
const ROOM = "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'";

/** Parts and websites that were taken out: their old addresses lead to what stands there now. */
const gone: Record<string, string> = JSON.parse(readFileSync(`${import.meta.dirname}/content/gone.json`, 'utf8'));
const OLD_SITES = ['radio-launch', 'fruit-shop', 'pot-shop', 'lamp-launch', 'chair-study', 'studio-notes'];

const config: NextConfig = {
  // A second build beside the running one: MATTER_BUILD=.next-lake npm run build
  distDir: process.env.MATTER_BUILD || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: import.meta.dirname },
  // The library is read from disk while the site runs. These are the only files a host has to pack with the connector and the downloads; the pages are made when the site is built.
  // The keys are written with a star: names in square brackets are not matched by this build tool, and then new parts would be missing online.
  outputFileTracingIncludes: Object.fromEntries(READERS.map((route) => [route,
    ['./generated/**/*.json', './generated/stills/*.jpg', ...pictures, './content/**/*.json', './public/parts/**/*', './public/assets/pictures/**/*', './public/assets/websites/*', './lib/**/*.mjs', './app/*/page.tsx']])),
  // The connector shows the small picture of a part. The large ones, the worn ones and the sheets of small pictures stay with the pages.
  outputFileTracingExcludes: Object.fromEntries(READERS.map((route) => [route, ['./public/lake/*-big.webp', './public/lake/*-worn.webp', './public/lake/tiles-*']])),
  // Copied code links its pictures here, so other sites must be allowed to load them.
  // Search engines may find the whole site, the parts from everyone included (decided 27 December 2026).
  // "From everyone" is one page of its own beside the lake (public/everyone/).
  async redirects() {
    return [...Object.entries(gone).map(([slug, kind]) => ({ source: `/parts/${slug}/:rest*`, destination: `/parts/${kind}`, permanent: false })), ...OLD_SITES.map((slug) => ({ source: `/websites/${slug}/:rest*`, destination: '/websites', permanent: false })), { source: `/websites/pair/:two(.*(?:${OLD_SITES.join('|')}).*)`, destination: '/websites', permanent: false }];
  },
  async rewrites() {
    return [{ source: '/everyone/:path*', destination: '/everyone/index.html' }];
  },
  async headers() {
    return [{ source: '/everyone/:path*', headers: [{ key: 'Content-Security-Policy', value: EVERYONE }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] }, { source: '/everyone/frame.html', headers: [{ key: 'Content-Security-Policy', value: ROOM }] }, { source: '/assets/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] }];
  },
};

export default config;
