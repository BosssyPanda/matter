import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { registry } from '../../data';
import { Kinds, List, Plain, counted, isApp, kinds, partBy, partsOf, sideOf } from '../../plain';

type Props = { params: Promise<{ slug: string }> };

/** Kinds and parts share one address: /parts/navigation, /parts/lever-frame, and /parts/app shows every app part. No part may carry the name of a kind. */
export const dynamicParams = false;
export const generateStaticParams = () => [...(sideOf(true).length ? ['app'] : []), ...kinds.map((k) => k.id), ...registry.parts.map((p) => p.slug)].map((slug) => ({ slug }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params, part = partBy(slug), kind = kinds.find((k) => k.id === slug);
  if (slug === 'app') return { title: 'All app parts', description: 'Every part of an app, by kind. Tap one to use it.' };
  return { title: part?.name ?? kind?.name, description: part?.line ?? `${partsOf(slug).length} ${isApp(slug) ? 'app' : 'website'} parts: ${partsOf(slug).map((p) => p.name).join(', ')}.` };
}

export default async function PartPage({ params }: Props) {
  const { slug } = await params, part = partBy(slug), kind = kinds.find((k) => k.id === (part?.shelf ?? part?.library ?? slug));
  if (slug === 'app') return <Plain title={`${counted(true)}.`}><Kinds app /></Plain>;
  if (!kind) notFound();
  if (!part) return <Plain title={kind.name}><List parts={partsOf(kind.id)} /></Plain>;
  return (
    <Plain title={part.name} line={part.line}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/lake/${part.slug}-big.webp`} alt={`${part.name} on a sample website`} width={1440} height={900} loading="lazy" />
      <p><a href={part.view.site.src}>See it run</a></p>
      <p><a href={`/code/part/${part.slug}/html/${part.slug}.html`}>Take the code</a></p>
      <h2><a href={`/parts/${kind.id}`}>More {kind.name.toLowerCase()}</a></h2>
      <List parts={partsOf(kind.id).filter((p) => p !== part)} />
    </Plain>
  );
}
