import type { Metadata } from 'next';
import { Plain, Winners, sites, winners } from '../plain';

export const metadata: Metadata = { title: 'Websites', description: 'Finished websites made of MATTER parts. Look at them, pair two into a new one, and see award winners.' };

export default function Websites() {
  return (
    <Plain title={`${sites.length} finished websites.`} line="All of them are made of MATTER parts. Their names, words and products are samples.">
      <ul>{sites.map((s) => <li key={s.slug}><a href={`/websites/${s.slug}`}>{s.name}</a> {s.line}</li>)}</ul>
      <h2><a href="/websites/winners/all">Award winners</a></h2>
      <p>Not made by us. We only link to them.</p>
      <Winners list={winners} />
    </Plain>
  );
}
