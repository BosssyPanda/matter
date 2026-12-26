import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { registry } from './data';
import { Start } from './start';
import './lake.css';

export const metadata: Metadata = { metadataBase: new URL(process.env.MATTER_URL || 'http://localhost:4401'), title: { default: 'MATTER', template: '%s, MATTER' }, description: 'Working website parts you can try, mix and copy.' };
export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' };

/** The stage that every screen of the lake is played on (app/lake/). Under it lies the plain page of the address, for browsers without scripts or WebGL 2. */
export default function Layout({ children }: { children: ReactNode }) {
  const count = `${registry.parts.length} website parts`;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <noscript><style>{'#plain{display:block!important}#lake,#view{display:none!important}html,body{overflow:auto!important;touch-action:auto!important}'}</style></noscript>
        <link rel="preload" href="/fonts/mona-sans.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/imbue.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body suppressHydrationWarning>
        <canvas id="lake" aria-hidden="true" />
        <div id="view">
          <header className="stage" id="top">
            <a className="mark" href="/">MATTER</a>
            <p id="count">{count}</p>
            <b id="shout" aria-hidden="true">{count}.</b>
            <nav aria-label="Site">
              <a href="/parts" data-at="parts">Parts</a>
              <a href="/mix" data-at="mix">Mix</a>
              <a href="/websites" data-at="websites">Websites</a>
              <a href="/connect" data-at="connect">Connect</a>
              <i id="here" aria-hidden="true" />
            </nav>
          </header>
          <main className="stage" id="words" />
          <div className="stage" id="live" />
          <div className="stage" id="hits" role="group" aria-label="Pages in the water" />
          <nav className="stage" id="marks" aria-label="Kinds of parts" />
        </div>
        <p id="said" role="status" className="vh" />
        <div id="plain">{children}</div>
        <Start />
      </body>
    </html>
  );
}
