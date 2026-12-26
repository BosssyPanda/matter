import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { registry } from '../../../data';
import { Plain, partBy } from '../../../plain';

type Props = { params: Promise<{ slug: string; view: string }> };

/** A part up close with its settings (open), and its code (code). */
export const dynamicParams = false;
export const generateStaticParams = () => registry.parts.flatMap((p) => ['open', 'code'].map((view) => ({ slug: p.slug, view })));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, view } = await params, part = partBy(slug);
  return { title: view === 'code' ? `The code of ${part?.name}` : part?.name, description: part?.line, alternates: { canonical: `/parts/${slug}` } };
}

export default async function PartView({ params }: Props) {
  const part = partBy((await params).slug);
  if (!part) notFound();
  return (
    <Plain title={part.name} line={part.line}>
      <p><a href={part.view.site.src}>See it run</a></p>
      <p><a href={`/code/part/${part.slug}/html/${part.slug}.html`}>Take the code</a></p>
      <p><a href={`/parts/${part.slug}`}>Back to {part.name}</a></p>
    </Plain>
  );
}
