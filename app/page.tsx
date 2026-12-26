import { preload } from 'react-dom';
import { Kinds, Plain, counted } from './plain';

export default function Home() {
  preload('/lake/tiles-first.webp', { as: 'fetch', crossOrigin: 'anonymous' }); // the entrance starts with this one picture
  return <Plain title={`${counted()}.`} line="Working website parts you can try, mix and copy."><Kinds /></Plain>;
}
