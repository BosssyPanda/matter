import type { WorldDef } from './types';

/**
 * The twelve worlds, in the order of the rack: Look, Build, Life.
 * To show another part in a world, change `part` (a slug from the registry). Nothing else has to change:
 * a world works with any part of its kind.
 */
export const WORLDS: WorldDef[] = [
  { kind: 'type', part: 'elbow-room', view: 'alone',
    what: 'Type is the letters on your page: which typeface, how big, how tight.', hint: 'Run the pointer over the letters.' },
  { kind: 'colour', part: 'enamel-chart', view: 'alone',
    what: 'Colour is the paint of your page. Here you see which colours go together.', hint: 'Pick a chip.' },
  { kind: 'materials', part: 'hammered-copper', view: 'site',
    what: 'Materials are what your page feels made of: metal, stone, paper.', hint: 'Move the lamp. Click to strike a dent.' },
  { kind: 'backgrounds', part: 'pool-floor', view: 'site',
    what: 'A background is what lies behind everything else on the page.', hint: 'Touch the water.' },
  { kind: 'layout', part: 'tall-doors', view: 'alone',
    what: 'Layout decides where everything stands on the page.', hint: 'Click a door.' },
  { kind: 'sections', part: 'cast-weights', view: 'alone',
    what: 'A section is one finished piece of a page: an opening, a story, a price.', hint: 'Lift a weight by its ring.' },
  { kind: 'navigation', part: 'lever-frame', view: 'alone',
    what: 'Navigation is the menu: how visitors get from place to place.', hint: 'Pull a lever.' },
  { kind: 'controls', part: 'rotary-selector', view: 'alone',
    what: 'A control is something a visitor uses: a dial, a switch, a field.', hint: 'Turn the dial, or click a name.' },
  { kind: 'imagery', part: 'letter-windows', view: 'site',
    what: 'Imagery is the pictures, and how they are framed.', hint: 'Hold the pointer down on the letters.' },
  { kind: 'effects', part: 'reeded-glass', view: 'alone',
    what: 'An effect changes how something looks: ribbed glass, grain, blur.', hint: 'Drag the glass over the words.' },
  { kind: 'motion', part: 'prism-billboard', view: 'alone',
    what: 'Motion is how things arrive and leave a page.', hint: 'Press Turn.' },
  { kind: 'interaction', part: 'iron-filings', view: 'alone',
    what: 'Interaction is how a thing answers your touch.', hint: 'Move over the word. Your pointer is the magnet.' },
];

/** Where "All <kind> parts" goes. */
export const allPartsHref = (kind: string) => `/parts#${kind}`;
