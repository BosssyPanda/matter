import type { Metadata } from 'next';
import { Kinds, Plain, counted } from '../plain';

export const metadata: Metadata = { title: 'All parts', description: 'Every part, by kind. Tap one to use it.' };

export default function Parts() {
  return <Plain title={`${counted()}.`}><Kinds /></Plain>;
}
