import { Frame, Say, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { luminance, onScreen, slotOf } from '../act-kit';
import './colour.css';

/** Colour: the whole world is painted. Chips on the steel board at the right two thirds, the name at the left. */
export default function ColourWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <div className="w-paint" aria-hidden="true" />
      <Say {...p} className="w-left" />
      <Frame part={p.part} className="w-board" />
    </WorldRoot>
  );
}

const FALLBACK: Record<string, string> = { Bone: '#d8d2bf', Putty: '#c4b89a', Ash: '#8d8f8c', Slate: '#4a5560', Soot: '#26292b', Straw: '#d9c27a', Marigold: '#e6a21a', Terracotta: '#c0553a', Vermilion: '#d8381f', Oxblood: '#5a1a1c' };

/** The colour of a chip: read from its canvas, else from the table. */
function colourOf(chip: HTMLElement, name: string) {
  try {
    const cv = chip.querySelector('canvas'); if (cv) {
      const t = document.createElement('canvas'); t.width = 6; t.height = 6; const g = t.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(cv, cv.width * 0.3, cv.height * 0.55, cv.width * 0.4, cv.height * 0.3, 0, 0, 6, 6);
      const d = g.getImageData(2, 2, 1, 1).data; if (d[3] > 200) return `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
  } catch { /* the canvas cannot be read */ }
  return FALLBACK[name] ?? '#c0553a';
}

/** A chip is picked, the world repaints as a wave from it. Three picks, 700 ms apart. */
export const act: Act = async (c) => {
  const slot = slotOf(c), paint = c.root.querySelector<HTMLElement>('.w-paint'), w = c.root.querySelector<HTMLElement>('.w'); if (!slot || !paint || !w) return;
  const chips = c.part.all('button.mt-enamel-chart__chip'); if (!chips.length) return;
  const pick = ['Marigold', 'Slate', 'Terracotta'].map((n) => chips.find((ch) => ch.textContent?.includes(n))).map((ch, i) => ch ?? chips[[6, 3, 7][i]]).filter(Boolean) as HTMLElement[];
  const reach = Math.hypot(c.size.w, c.size.h);
  for (const chip of pick) {
    const name = (chip.textContent ?? '').replace(/[0-9]/g, '').replace(/^(Wall|Trim|Door)/, '').trim(), col = colourOf(chip, name), at = onScreen(c, slot, chip) ?? { x: c.size.w * 0.6, y: c.size.h * 0.4 };
    c.part.press(chip);
    paint.style.background = ''; paint.style.setProperty('--paint', col); paint.dataset.on = '';
    const light = luminance(col) > 0.3;
    try {
      await c.frames(reach / 3600 * 1000, (t) => { const r = t * reach; paint.style.clipPath = `circle(${r.toFixed(0)}px at ${at.x.toFixed(0)}px ${at.y.toFixed(0)}px)`; if (t > 0.25) w.classList.toggle('dark', !light); });
    } finally { // also when the show is cut short: never half a wave
      w.style.setProperty('--ground', col); w.classList.toggle('dark', !light); paint.style.clipPath = 'circle(0px at 0 0)';
    }
    c.hit({ x: at.x, y: at.y, amp: 3, dust: 8 });
    await c.wait(520);
  }
};
