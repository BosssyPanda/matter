import { existsSync, readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

/** The routes that read the library from disk while the site runs. */
const READERS = ['/websites/*', '/mcp', '/code/*'];
const registry = `${import.meta.dirname}/generated/registry.json`;
const pictures: string[] = existsSync(registry) ? JSON.parse(readFileSync(registry, 'utf8')).parts.map((p: { slug: string }) => `./public/lake/${p.slug}.webp`) : [];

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
  // X-Robots-Tag keeps the site out of search engines until the founder says otherwise (decided 25 December 2026). Take that line out to be found.
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }, { source: '/assets/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] }];
  },
};

export default config;
