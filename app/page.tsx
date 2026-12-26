import { preload } from 'react-dom';
import { registry } from './data';
import { Kinds, Plain } from './plain';

export default function Home() {
  preload('/lake/tiles-first.webp', { as: 'fetch', crossOrigin: 'anonymous' }); // the entrance starts with this one picture
  return <Plain title={`${registry.parts.length} website parts.`} line="Working website parts you can try, mix and copy."><Kinds /></Plain>;
}
