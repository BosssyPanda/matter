import type { Metadata } from 'next';
import { Needs, Plain } from '../plain';

export const metadata: Metadata = { title: 'Mix', description: 'Your own website stands in the water and wears the parts you tap.' };

export default function Mix() {
  return <Plain title="What are you making?" line="Tap a part and your website wears it."><Needs /></Plain>;
}
