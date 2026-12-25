import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: import.meta.dirname },
  // The library is read from disk while the site runs. These are the only files a host has to pack with the pages and the connector.
  outputFileTracingIncludes: Object.fromEntries(['/', '/parts', '/parts/[slug]', '/mix', '/websites', '/connect', '/mcp', '/code/[...path]'].map((route) => [route,
    ['./generated/**/*.json', './content/**/*.json', './public/parts/**/*', './public/assets/pictures/**/*', './lib/**/*.mjs', './app/*/page.tsx']])),
  // Copied code links its pictures here, so other sites must be allowed to load them.
  async headers() {
    return [{ source: '/assets/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] }];
  },
};

export default config;
