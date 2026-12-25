import type { ComponentType } from 'react';
import type { Kind, WorldProps } from './types';
import Type from './worlds/type';
import Colour from './worlds/colour';
import Materials from './worlds/materials';
import Backgrounds from './worlds/backgrounds';
import Layout from './worlds/layout-kind';
import Sections from './worlds/sections';
import Navigation from './worlds/navigation';
import Controls from './worlds/controls';
import Imagery from './worlds/imagery';
import Effects from './worlds/effects';
import Motion from './worlds/motion';
import Interaction from './worlds/interaction';

/** The compositions, for the server. The acts live in the same files but are loaded by the browser only when needed (acts.ts). */
export const VIEWS: Record<Kind, ComponentType<WorldProps>> = { type: Type, colour: Colour, materials: Materials, backgrounds: Backgrounds, layout: Layout, sections: Sections, navigation: Navigation, controls: Controls, imagery: Imagery, effects: Effects, motion: Motion, interaction: Interaction };
