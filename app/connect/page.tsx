import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { websitesData } from '../websites/data';
import { Connect } from './connect';

export const metadata: Metadata = { title: 'Connect', description: 'Plug an AI tool into MATTER. It can look through the parts and fetch any of them.' };
export const dynamic = 'force-dynamic';

/** The address of the connector is the address this page runs on, so what is copied here is what really answers. */
export default async function ConnectPage() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:4400';
  const proto = h.get('x-forwarded-proto') ?? (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) ? 'http' : 'https');
  const d = websitesData();
  const copper = d.kinds.some((k) => k.id === 'materials' && k.parts.some((p) => p.slug === 'hammered-copper'));
  return <Connect origin={`${proto}://${host}`} sites={d.sites} kinds={d.kinds} copper={copper} />;
}
