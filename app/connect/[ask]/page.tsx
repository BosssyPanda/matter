import type { Metadata } from 'next';
import Connect from '../page';

/** The five things you can say on the Connect page: app/lake/connect.js. */
export const dynamicParams = false;
export const generateStaticParams = () => ['find', 'add', 'list', 'pair', 'copper'].map((ask) => ({ ask }));
export const metadata: Metadata = { title: 'Connect', alternates: { canonical: '/connect' } };
export default Connect;
