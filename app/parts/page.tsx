import type { Metadata } from 'next';
import { Bar } from '../bar';
import { mapData } from '../map/data';
import { PartsMap } from '../map/map';
import '../map/map.css';

export const metadata: Metadata = { title: 'Parts', description: 'Every part, by kind. Press a kind to open it, and use its parts right there.' };

/** The map: three groups, twelve kinds, each with its best part running live. See app/map/README.md. */
export default function Parts() {
  return <PartsMap data={mapData()} bar={<Bar here="parts" line="Every part, by kind. Press a kind to open it." />} />;
}
