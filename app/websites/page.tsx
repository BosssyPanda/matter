import type { Metadata } from 'next';
import { websitesData } from './data';
import { Websites } from './websites';

export const metadata: Metadata = { title: 'Websites', description: 'Finished websites made of MATTER parts. Look at them, pair two into a new one, and see award winners.' };
export const dynamic = 'force-dynamic';

export default function WebsitesPage() {
  return <Websites data={websitesData()} />;
}
