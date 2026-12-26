import type { NextConfig } from 'next';

const config: NextConfig = {
  // A second build beside the running one: MATTER_BUILD=.next-lake npm run build
  distDir: process.env.MATTER_BUILD || '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: import.meta.dirname },
  // The library is read from disk while the site runs. These are the only files a host has to pack with the connector and the downloads; the pages are made when the site is built.
  outputFileTracingIncludes: Object.fromEntries(['/websites/[...view]', '/mcp', '/code/[...path]'].map((route) => [route,
    ['./generated/**/*.json', './generated/stills/*.jpg', './content/**/*.json', './public/parts/**/*', './public/assets/pictures/**/*', './public/assets/websites/*', './lib/**/*.mjs', './app/*/page.tsx']])),
  // Copied code links its pictures here, so other sites must be allowed to load them.
  // X-Robots-Tag keeps the site out of search engines until the founder says otherwise (decided 25 December 2026). Take that line out to be found.
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }, { source: '/assets/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] }];
  },
};

export default config;
