import type { Act, Kind } from './types';

/** The acts and the passages are loaded after the first screen, one small file each. */
type ActModule = { act?: Act; live?: (c: import('./types').ActCtx) => void };
export const ACTS: Record<string, () => Promise<ActModule>> = {
  what: () => import('./first/what'),
  ending: () => import('./ending/act'),
  type: () => import('./worlds/type'),
  colour: () => import('./worlds/colour'),
  materials: () => import('./worlds/materials'),
  backgrounds: () => import('./worlds/backgrounds'),
  layout: () => import('./worlds/layout-kind'),
  sections: () => import('./worlds/sections'),
  navigation: () => import('./worlds/navigation'),
  controls: () => import('./worlds/controls'),
  imagery: () => import('./worlds/imagery'),
  effects: () => import('./worlds/effects'),
  motion: () => import('./worlds/motion'),
  interaction: () => import('./worlds/interaction'),
};

import type { Passage } from './types';
type PassageModule = { default: Passage };
export const PASSAGES: Record<string, () => Promise<PassageModule>> = {
  first: () => import('./first/passage'),
  what: () => import('./first/what-passage'),
  type: () => import('./passages/type'),
  colour: () => import('./passages/colour'),
  materials: () => import('./passages/materials'),
  backgrounds: () => import('./passages/backgrounds'),
  layout: () => import('./passages/layout-kind'),
  sections: () => import('./passages/sections'),
  navigation: () => import('./passages/navigation'),
  controls: () => import('./passages/controls'),
  imagery: () => import('./passages/imagery'),
  effects: () => import('./passages/effects'),
  motion: () => import('./passages/motion'),
  interaction: () => import('./passages/interaction'),
};
export const KIND_ORDER: Kind[] = ['type', 'colour', 'materials', 'backgrounds', 'layout', 'sections', 'navigation', 'controls', 'imagery', 'effects', 'motion', 'interaction'];
