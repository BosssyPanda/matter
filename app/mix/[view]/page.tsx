import type { Metadata } from 'next';
import { Needs, Plain, kinds } from '../../plain';

const VIEWS: Record<string, string> = { start: 'What are you making?', alone: 'Your website', code: 'The code of your website' };
type Props = { params: Promise<{ view: string }> };

/** The fitting room with one kind of part in front, the first question, your website alone, and its code. */
export const dynamicParams = false;
export const generateStaticParams = () => [...Object.keys(VIEWS), ...kinds.map((k) => k.id)].map((view) => ({ view }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await params;
  return { title: VIEWS[view] ?? 'Your website', alternates: { canonical: '/mix' } };
}

export default async function MixView({ params }: Props) {
  return <Plain title={VIEWS[(await params).view] ?? 'Your website'}><Needs /></Plain>;
}
