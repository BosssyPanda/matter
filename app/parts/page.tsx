import type { Metadata } from 'next';
import { registry } from '../data';
import { Kinds, Plain } from '../plain';

export const metadata: Metadata = { title: 'All parts', description: 'Every part, by kind. Tap one to use it.' };

export default function Parts() {
  return <Plain title={`${registry.parts.length} website parts.`}><Kinds /></Plain>;
}
