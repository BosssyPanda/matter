import type { Metadata } from 'next';
import { Plain } from './plain';

export const metadata: Metadata = { title: 'Not found' };

export default function NotFound() {
  return <Plain title="Nothing stands here."><p><a href="/parts">All parts</a></p></Plain>;
}
