import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Needs, Plain, Winners, sites, winnerSlug, winners } from '../../plain';

type Props = { params: Promise<{ view: string[] }> };

/** Everything below /websites: all, <website>, <website>/look, winners, winners/all, winners/<winner>, pair/<one>+<other>. */
export const generateStaticParams = () => [['all'], ['winners'], ['winners', 'all'], ...sites.flatMap((s) => [[s.slug], [s.slug, 'look']]), ...winners.map((w) => ['winners', winnerSlug(w)])].map((view) => ({ view }));
const site = (slug?: string) => sites.find((s) => s.slug === slug);
/** What an address means, or nothing when it means nothing. */
const meaning = ([a, b, c]: string[]) => {
  if (c !== undefined) return null;
  if (a === 'all' && !b) return { title: `${sites.length} finished websites.`, sites };
  if (a === 'winners') return !b || b === 'all' ? { title: `${winners.length} award winners.`, winners } : { title: '', winners: winners.filter((w) => winnerSlug(w) === b) };
  if (a === 'pair') {
    const [one, other] = decodeURIComponent(b ?? '').split('+').map(site);
    return one && other ? { title: `${one.name} + ${other.name}`, line: 'Two finished websites made into one.' } : null;
  }
  const s = site(a);
  return s && (!b || b === 'look') ? { title: s.name, line: s.line } : null;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = meaning((await params).view);
  return { title: m?.title || m?.winners?.[0]?.name, description: m?.line };
}

export default async function WebsitesView({ params }: Props) {
  const m = meaning((await params).view);
  if (!m || m.winners?.length === 0) notFound();
  return (
    <Plain title={m.title || m.winners![0].name} line={m.line}>
      {m.sites && <ul>{m.sites.map((s) => <li key={s.slug}><a href={`/websites/${s.slug}`}>{s.name}</a> {s.line}</li>)}</ul>}
      {m.winners ? <><p>Not made by us. We only link to them.</p><Winners list={m.winners} /></> : !m.sites && <Needs />}
    </Plain>
  );
}
