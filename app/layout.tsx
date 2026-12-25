import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './world.css';

export const metadata: Metadata = { title: { default: 'MATTER', template: '%s, MATTER' }, description: 'Working website parts you can try, mix and copy.' };
export const viewport: Viewport = { themeColor: '#c9ccca' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="stylesheet" href="/fonts/fonts.css" /></head>
      <body>
        {/* Cuts words into the floor: shade along their upper left edge, sun along their lower right one. */}
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <filter id="carve" x="-5%" y="-5%" width="110%" height="112%">
            <feOffset in="SourceAlpha" dx="4" dy="4" result="o" /><feGaussianBlur in="o" stdDeviation=".5" result="ob" /><feComposite in="SourceAlpha" in2="ob" operator="out" result="shade" /><feFlood floodColor="#1b2024" floodOpacity=".82" /><feComposite in2="shade" operator="in" result="wall" />
            <feOffset in="SourceAlpha" dx="1.4" dy="1.4" result="l" /><feComposite in="l" in2="SourceAlpha" operator="out" result="edge" /><feFlood floodColor="#fffdf6" floodOpacity=".85" /><feComposite in2="edge" operator="in" result="light" />
            <feMerge><feMergeNode in="light" /><feMergeNode in="SourceGraphic" /><feMergeNode in="wall" /></feMerge>
          </filter>
        </svg>
        {children}
      </body>
    </html>
  );
}
