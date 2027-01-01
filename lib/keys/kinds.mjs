/** The kinds of app parts. A website wears none of them: they are taken one by one. */
export const APP = ['fields', 'choices', 'dates', 'buttons', 'tables', 'dialogs', 'messages', 'frames', 'pieces', 'charts', 'chat', 'shop', 'people', 'media', 'screens', 'icons', 'sounds'];
/** The enamel each kind stands on in its sample app, picked by the founder on 27 December 2026: every kind its own colour, so that the dark parts stand out on the black water. The parts themselves stay as they are. */
export const HUE = { fields: '#0c5c66', choices: '#2347ad', dates: '#a5301f', buttons: '#1d6440', tables: '#36566b', dialogs: '#6a2a52', messages: '#94501a', frames: '#1b3163', pieces: '#0f6f5a', charts: '#5d5716', chat: '#8a2d44', shop: '#7d3a1e', people: '#6e4c14', media: '#124c70', screens: '#3d2a1c', icons: '#1f4a52', sounds: '#5a2230' };
/** Shelves hold parts that people look for by themselves, although the fitting room wears them like another kind: what opens a page and what plays while it scrolls are sections, a style (a whole look with a name) is worn where a colour is worn and brings its typeface along. Such a part says "shelf" in its meta.json. */
export const HOME = { openings: 'sections', stories: 'sections', styles: 'colour', changes: 'motion', pointers: 'interaction', loading: 'motion', presses: 'interaction' };
export const SHELVES = Object.keys(HOME);
/** Where a part stands in the library. */
export const shelfOf = (p) => p.shelf ?? p.library;
