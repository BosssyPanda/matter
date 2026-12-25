'use client';

// The settings as hardware. A range is a milled slot with a red inlay and a steel cap, a colour is an enamel chip in a rubber tray,
// words are a field cut into the steel, a choice is a row of rubber keys, a switch is a rocker and a picture is a row of small keys.
// Every one acts on the first movement and keeps acting while the hand moves.
import { useId, type ReactNode } from 'react';
import { MAX_TEXT } from './values';
import { srcOf, type Control, type Picture, type Value, type Values } from './types';

type Change = (key: string, value: Value) => void;
const unit = (c: Control) => (c.unit ? ` ${c.unit}` : '');

function Range({ c, v, change }: { c: Control; v: number; change: Change }) {
  const id = useId();
  const min = c.min ?? 0, max = c.max ?? 100;
  return (
    <div className="ctl">
      <div className="ctl-head"><label htmlFor={id}>{c.label}</label><output htmlFor={id}>{v}{unit(c)}</output></div>
      <div className="rail">
        <input id={id} type="range" min={min} max={max} step={c.step || 1} value={v} style={{ '--t': (v - min) / (max - min || 1) } as React.CSSProperties} onChange={(e) => change(c.key, Number(e.target.value))} />
        <span className="ticks" aria-hidden="true" /><span className="end l" aria-hidden="true">{min}</span><span className="end r" aria-hidden="true">{max}</span>
      </div>
    </div>
  );
}

function Words({ c, v, change }: { c: Control; v: string; change: Change }) {
  const id = useId();
  const long = String(c.default).length > 36 || v.length > 36;
  const props = { id, className: 'field', value: v, maxLength: MAX_TEXT, autoComplete: 'off', spellCheck: false, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(c.key, e.target.value.replace(/\s+/g, ' ')) };
  return <div className="ctl"><label htmlFor={id}>{c.label}</label>{long ? <textarea rows={3} {...props} /> : <input type="text" {...props} />}</div>;
}

function Switch({ c, v, change }: { c: Control; v: boolean; change: Change }) {
  const id = useId();
  return (
    <div className="ctl ctl-switch">
      <div className="ctl-head"><span className="lab" id={id}>{c.label}</span><button type="button" className="rocker" role="switch" aria-checked={v} aria-labelledby={id} onClick={() => change(c.key, !v)} /></div>
    </div>
  );
}

function Keys({ children, label, className = '' }: { children: ReactNode; label: string; className?: string }) {
  const id = useId();
  return <div className="ctl"><span className="lab" id={id}>{label}</span><div className={`keys ${className}`} role="radiogroup" aria-labelledby={id}>{children}</div></div>;
}

/** A key of black rubber that is also a radio button, so the arrow keys work. */
function Cap({ name, checked, onPick, label, children }: { name: string; checked: boolean; onPick: () => void; label?: string; children: ReactNode }) {
  return (
    <label className="block dark keycap lifts" style={{ '--finish': 'url(/assets/finishes/black-rubber.webp)', '--edge': 'url(/assets/edges/black-rubber.webp)' } as React.CSSProperties}>
      <span className="face" aria-hidden="true" />
      <input type="radio" name={name} checked={checked} onChange={onPick} aria-label={label} />
      <i aria-hidden="true" />{children}
    </label>
  );
}

function Tray({ colours, values, change }: { colours: Control[]; values: Values; change: Change }) {
  return (
    <div className="tray" style={{ '--n': Math.min(3, colours.length) } as React.CSSProperties} role="group" aria-label="Colours">
      {colours.map((c) => {
        const v = String(values[c.key]);
        return (
          <label className="chipc" key={c.key}>
            <input type="color" value={v} aria-label={c.label} onChange={(e) => change(c.key, e.target.value)} />
            <span className="chip" style={{ '--c': v } as React.CSSProperties} />
            <span className="cap">{c.label}</span><span className="hex">{v}</span>
          </label>
        );
      })}
    </div>
  );
}

export function Settings({ controls, values, pictures, change }: { controls: Control[]; values: Values; pictures: Picture[]; change: Change }) {
  const group = useId();
  const colours = controls.filter((c) => c.type === 'color');
  const rows: ReactNode[] = [];
  let tray = false;
  for (const c of controls) {
    const v = values[c.key];
    if (c.type === 'color') { if (!tray) { tray = true; rows.push(<Tray key="colours" colours={colours} values={values} change={change} />); } continue; }
    if (c.type === 'range') rows.push(<Range key={c.key} c={c} v={Number(v)} change={change} />);
    else if (c.type === 'text') rows.push(<Words key={c.key} c={c} v={String(v ?? '')} change={change} />);
    else if (c.type === 'toggle') rows.push(<Switch key={c.key} c={c} v={!!v} change={change} />);
    else if (c.type === 'select') rows.push(<Keys key={c.key} label={c.label}>{(c.options || []).map((o) => <Cap key={String(o)} name={`${group}-${c.key}`} checked={String(o) === String(v)} onPick={() => change(c.key, String(o))}>{String(o)}</Cap>)}</Keys>);
    else if (c.type === 'image') {
      const now = srcOf(v);
      rows.push(<Keys key={c.key} label={c.label} className="pics">{pictures.map((p) => <Cap key={p.slug} name={`${group}-${c.key}`} checked={now === p.file} label={p.title} onPick={() => change(c.key, p.file)}><img src={p.small} alt="" width={44} height={30} loading="lazy" decoding="async" /></Cap>)}</Keys>);
    }
  }
  return <>{rows.length ? rows : <p className="none">Nothing to change here.</p>}</>;
}
