import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Bar } from '../../bar';
import { Block, DARK } from '../../block';
import { registry } from '../../data';
import { Bench } from './bench';
import { Look } from './mate';
import { goesWith, neighbours } from './related';
import type { BenchPart, Control, Picture, Source } from './types';

type Props = { params: Promise<{ slug: string }> };
// The registry holds more of a part than app/data.ts names; this is the part of it this page reads.
type Entry = (typeof registry.parts)[number] & { controls?: Control[]; meantToBe?: string[]; source?: Source; deps?: Record<string, string> };

const find = async ({ params }: Props) => { const { slug } = await params; return registry.parts.find((p) => p.slug === slug) as Entry | undefined; };
const kind = (id: string) => registry.libraries.find((l) => l.id === id);

export const dynamicParams = false;
export const generateStaticParams = () => registry.parts.map((p) => ({ slug: p.slug }));
export async function generateMetadata(props: Props): Promise<Metadata> { const part = await find(props); return { title: part?.name, description: part?.line }; }

export default async function PartPage(props: Props) {
  const part = await find(props);
  if (!part) notFound();
  const library = kind(part.library);
  const pictures = (registry as unknown as { pictures?: Picture[] }).pictures ?? [];
  const bench: BenchPart = {
    slug: part.slug, name: part.name, line: part.line, library: part.library, libraryName: library?.name ?? part.library, finish: library?.finish ?? 'concrete',
    controls: part.controls ?? [], meantToBe: part.meantToBe ?? [], source: part.source ?? {}, deps: part.deps ?? {}, stage: part.stage, fit: (part as { fit?: string }).fit ?? 'fill',
    interactive: part.interactive, site: part.view.site, alone: part.view.alone.src === part.view.site.src ? null : part.view.alone,
  };
  const mates = goesWith(part);
  const { prev, next } = neighbours(part);
  return (
    <main>
      <Bar here="parts">
        {prev && <Block href={`/parts/${prev.slug}`} finish="brushed-steel" high={16} className="bar-step"><span className="cut" aria-hidden="true">←</span><span className="sr-only">Before it: {prev.name}</span></Block>}
        <Block href={`/parts#${part.library}`} finish={bench.finish} high={16} className="bar-kind"><span className={DARK.test(bench.finish) ? 'cut' : 'on-tape'}>All {bench.libraryName.toLowerCase()} parts</span></Block>
        {next && <Block href={`/parts/${next.slug}`} finish="brushed-steel" high={16} className="bar-step"><span className="cut" aria-hidden="true">→</span><span className="sr-only">After it: {next.name}</span></Block>}
      </Bar>
      <Bench part={bench} pictures={pictures.map(({ slug, file, small, title, alt }) => ({ slug, file, small, title, alt }))} />
      <div className="bp">
        <div className="below">
          {mates.length > 0 && (
            <section className="mates" aria-labelledby="mates-h">
              <h2 id="mates-h" className="big carved" style={{ gridColumn: '1 / -1', marginBottom: 0 }}>Goes well with it</h2>
              {mates.map((m) => {
                const k = kind(m.library);
                const v = m.view.alone;
                return (
                  <article className="mate" key={m.slug}>
                    <Block finish="brushed-steel" high={40} className="bp-window">
                      <div className="plate2 cut"><span>{k?.name}</span></div>
                      <Look name={m.name} src={v.src} w={v.w} h={v.h} bg={m.stage?.bg} />
                    </Block>
                    <h3 className="cut"><Link href={`/parts/${m.slug}`}>{m.name}</Link></h3>
                    <p>{m.line}</p>
                  </article>
                );
              })}
            </section>
          )}
          {(prev || next) && (
            <nav className="more" aria-label={`More ${library?.name ?? ''}`}>
              {prev && <Block href={`/parts/${prev.slug}`} finish={library?.finish ?? 'concrete'} high={26} className="prev"><small className="cut">Before it in {library?.name}</small><b className="cut">{prev.name}</b></Block>}
              {next && <Block href={`/parts/${next.slug}`} finish={library?.finish ?? 'concrete'} high={26} className="next"><small className="cut">After it in {library?.name}</small><b className="cut">{next.name}</b></Block>}
            </nav>
          )}
        </div>
      </div>
    </main>
  );
}
