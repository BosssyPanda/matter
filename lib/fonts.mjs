// Approved typefaces. All SIL Open Font License, from Google Fonts. Parts name families; the exporter adds the right link.
// family: Google Fonts css2 query
export const FONTS = {
  'Anybody': 'Anybody:wdth,wght@50..150,100..900', 'Science Gothic': 'Science+Gothic:wdth,wght@50..200,100..900', 'Big Shoulders': 'Big+Shoulders:wght@100..900',
  'Big Shoulders Stencil': 'Big+Shoulders+Stencil:wght@100..900', 'Gasoek One': 'Gasoek+One', 'Boldonse': 'Boldonse', 'Stack Sans Notch': 'Stack+Sans+Notch:wght@200..700',
  'BBH Bogle': 'BBH+Bogle', 'BBH Bartle': 'BBH+Bartle', 'BBH Hegarty': 'BBH+Hegarty', 'Bagel Fat One': 'Bagel+Fat+One', 'Jaro': 'Jaro', 'Dela Gothic One': 'Dela+Gothic+One',
  'Martian Mono': 'Martian+Mono:wdth,wght@75..112.5,100..800', 'Handjet': 'Handjet:wght@100..900', 'Krona One': 'Krona+One', 'Tourney': 'Tourney:wdth,wght@75..125,100..900',
  'Climate Crisis': 'Climate+Crisis', 'Special Gothic Expanded One': 'Special+Gothic+Expanded+One', 'Saira': 'Saira:wdth,wght@50..125,100..900', 'Hubot Sans': 'Hubot+Sans:wdth,wght@75..125,200..900',
  'Mona Sans': 'Mona+Sans:wdth,wght@75..125,200..900', 'Atkinson Hyperlegible Next': 'Atkinson+Hyperlegible+Next:wght@200..800', 'Chivo Mono': 'Chivo+Mono:wght@100..900', 'Michroma': 'Michroma',
  'Newsreader': 'Newsreader:opsz,wght@6..72,200..800', 'Literata': 'Literata:opsz,wght@7..72,200..900', 'Gloock': 'Gloock', 'Bodoni Moda': 'Bodoni+Moda:opsz,wght@6..96,400..900', 'Young Serif': 'Young+Serif',
  'Imbue': 'Imbue:opsz,wght@10..100,100..900', 'Piazzolla': 'Piazzolla:opsz,wght@8..30,100..900', 'Texturina': 'Texturina:opsz,wght@12..72,100..900', 'Familjen Grotesk': 'Familjen+Grotesk:wght@400..700',
  'Schibsted Grotesk': 'Schibsted+Grotesk:wght@400..900', 'Reddit Sans Condensed': 'Reddit+Sans+Condensed:wght@200..900', 'Sometype Mono': 'Sometype+Mono:wght@400..700', 'Kode Mono': 'Kode+Mono:wght@400..700',
  'Jacquard 24': 'Jacquard+24', 'Pinyon Script': 'Pinyon+Script', 'Tilt Warp': 'Tilt+Warp', 'Nabla': 'Nabla', 'Workbench': 'Workbench', 'Sixtyfour': 'Sixtyfour', 'Rubik Mono One': 'Rubik+Mono+One',
};
export const fontUrl = (families = []) => (families.length ? `https://fonts.googleapis.com/css2?${families.map((f) => `family=${FONTS[f]}`).join('&')}&display=swap` : '');
