import type { Metadata } from 'next';
import '../map/map.css';
import { mixData } from './data';
import { Mix } from './mix';
import './mix.css';

export const metadata: Metadata = { title: 'Mix', description: 'A website in the middle, twelve kinds of parts around it. Tap a part and the website wears it.' };

/** The fitting room: see app/mix/README.md. */
export default function MixPage() {
  return <Mix data={mixData()} />;
}
