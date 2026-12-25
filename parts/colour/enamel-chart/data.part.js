const NS = 'http://www.w3.org/2000/svg';

// ---- The table. Twenty chips in board order (rows of five), thirty-four hand-made mixes, three of them per chip. ----
const CHIPS = [
  ['Bone', '#e6dcc8'], ['Putty', '#c4b79f'], ['Ash', '#9fa6a4'], ['Slate', '#4b5762'], ['Soot', '#23262b'],
  ['Straw', '#ebd58a'], ['Marigold', '#f0a91c'], ['Terracotta', '#bc5530'], ['Vermilion', '#df3f27'], ['Oxblood', '#6c1d26'],
  ['Blush', '#ebbba8'], ['Fuchsia', '#c72a78'], ['Lilac', '#b7a6da'], ['Violet', '#5a3a92'], ['Navy', '#172a55'],
  ['Sky', '#93bdda'], ['Cobalt', '#1e48b3'], ['Teal', '#0e7279'], ['Pine', '#1f5a3f'], ['Sage', '#a5b496'],
];
const ROLES = ['Wall', 'Awning', 'Door', 'Trim'];
// wall, awning, door, trim, amounts (they add up to 100), why it works, what it feels like, what it suits
const MIXES = [
  ['Bone', 'Vermilion', 'Navy', 'Marigold', [68, 20, 9, 3], 'Warm white lets the red speak, and navy keeps the door from fighting it.', 'bright and a little loud', 'cafés and ice-cream counters'],
  ['Bone', 'Teal', 'Terracotta', 'Marigold', [66, 22, 9, 3], 'Blue-green and orange-brown sit opposite each other, so each makes the other richer.', 'calm, with a warm middle', 'bookshops and florists'],
  ['Soot', 'Fuchsia', 'Bone', 'Marigold', [64, 22, 10, 4], 'Hot pink glows on near-black, and the pale door is the one place to go.', 'late and bold', 'bars and night kitchens'],
  ['Putty', 'Cobalt', 'Oxblood', 'Soot', [66, 20, 10, 4], 'Warm grey is quiet enough for a strong blue, and the dark red warms the door.', 'solid and old-fashioned', 'hardware and tool shops'],
  ['Ash', 'Vermilion', 'Soot', 'Bone', [70, 18, 9, 3], 'Grey stays out of the way, so the red and the black do all the talking.', 'sharp and urban', 'record shops and barbers'],
  ['Ash', 'Violet', 'Bone', 'Marigold', [64, 22, 10, 4], 'Violet and yellow are opposites. The yellow is kept tiny, so the rest stays cool.', 'cool, with one spark', 'galleries and studios'],
  ['Ash', 'Cobalt', 'Soot', 'Straw', [68, 20, 9, 3], 'Grey and black make a quiet frame, cobalt is the one colour, and a pale yellow line warms it.', 'crisp and modern', 'launderettes and design shops'],
  ['Slate', 'Marigold', 'Oxblood', 'Bone', [62, 22, 12, 4], 'Blue-grey is the cool dark and yellow the warm light. The wine-red door adds weight.', 'confident, a little theatrical', 'tailors and shoe shops'],
  ['Putty', 'Teal', 'Oxblood', 'Slate', [68, 20, 9, 3], 'Teal and wine-red are far enough apart to share a wall, and warm grey sits between them.', 'steady, a little formal', 'opticians and workshops'],
  ['Slate', 'Blush', 'Soot', 'Straw', [66, 22, 9, 3], 'Soft pink on blue-grey is gentle and a little unexpected. The black door gives it a spine.', 'tender, with an edge', 'bakeries and salons'],
  ['Soot', 'Marigold', 'Bone', 'Vermilion', [64, 22, 10, 4], 'Black with yellow is the oldest warning sign, and nobody misses it.', 'loud and workmanlike', 'garages and tool hire'],
  ['Soot', 'Teal', 'Blush', 'Straw', [66, 20, 10, 4], 'Deep blue-green and soft pink both glow against black.', 'moody and rich', 'cocktail bars and perfumers'],
  ['Sage', 'Cobalt', 'Soot', 'Marigold', [66, 22, 9, 3], 'Pale green stops the cobalt going cold, and the black door anchors it.', 'fresh and a bit sporty', 'bike shops and juice bars'],
  ['Straw', 'Cobalt', 'Navy', 'Vermilion', [60, 24, 12, 4], 'Blue and yellow are opposites. Navy deepens the door and a touch of red finishes it.', 'sunny and honest', 'fishmongers and toy shops'],
  ['Straw', 'Oxblood', 'Pine', 'Terracotta', [68, 20, 9, 3], 'Dark red and pale yellow are close in warmth, so they sit easily together.', 'warm, like an old tea room', 'delis and tea rooms'],
  ['Sky', 'Terracotta', 'Straw', 'Navy', [66, 22, 9, 3], 'Blue and orange are opposites, and pale yellow gets between them.', 'summery, a little Mediterranean', 'small hotels and ice-cream shops'],
  ['Navy', 'Marigold', 'Sky', 'Bone', [58, 26, 12, 4], 'Yellow on deep blue is the strongest pair there is, so the rest stays pale.', 'bold and nautical', 'chandlers and pubs'],
  ['Bone', 'Marigold', 'Teal', 'Soot', [68, 20, 9, 3], 'Yellow wants a cool partner and teal is one. Bone stays out of the way.', 'cheerful and clean', 'kids\u2019 shops and cafés'],
  ['Ash', 'Marigold', 'Oxblood', 'Navy', [66, 22, 9, 3], 'Yellow and wine-red are the old kitchen pair, and a cool grey wall lets both glow.', 'rich and homely', 'spice shops and delis'],
  ['Bone', 'Terracotta', 'Pine', 'Oxblood', [70, 18, 9, 3], 'Clay and bottle green are what a garden is made of.', 'earthy and relaxed', 'garden centres and potters'],
  ['Navy', 'Terracotta', 'Sage', 'Straw', [62, 22, 12, 4], 'Burnt orange on deep blue, softened by a sage door.', 'evening, with the lamps lit', 'restaurants and wine shops'],
  ['Blush', 'Terracotta', 'Oxblood', 'Soot', [66, 20, 10, 4], 'One warm family from pink to dark red, so nothing argues. Black draws the lines.', 'soft and sunny', 'salons and ceramics studios'],
  ['Putty', 'Fuchsia', 'Pine', 'Soot', [70, 18, 9, 3], 'Pink and deep green are opposites, and warm grey keeps the peace.', 'playful but grown up', 'gift shops and florists'],
  ['Lilac', 'Marigold', 'Navy', 'Bone', [64, 22, 10, 4], 'Pale violet and yellow are opposites. The navy door gives it some weight.', 'light and playful', 'toy shops and nurseries'],
  ['Pine', 'Straw', 'Oxblood', 'Vermilion', [68, 20, 9, 3], 'A dark green wall asks for something pale, and straw gives it without shouting. Wine red warms the door.', 'quiet and well kept', 'wine merchants and bookbinders'],
  ['Oxblood', 'Blush', 'Pine', 'Straw', [66, 20, 10, 4], 'Pink is oxblood turned down to a whisper. Green is its opposite, so the door is where the eye lands.', 'warm and romantic, with a cool door', 'chocolate shops and florists'],
  ['Teal', 'Marigold', 'Bone', 'Vermilion', [60, 24, 12, 4], 'A teal wall makes yellow and red look hot.', 'bright, almost tropical', 'juice bars and surf shops'],
  ['Violet', 'Marigold', 'Lilac', 'Bone', [60, 24, 12, 4], 'Violet and yellow are opposites, and the lilac door softens the jump.', 'dramatic but friendly', 'theatres and record shops'],
  ['Cobalt', 'Straw', 'Vermilion', 'Bone', [66, 20, 10, 4], 'Blue, yellow and red with nothing between them only works because the blue is the big one.', 'bright and plain-spoken', 'toy shops and fish counters'],
  ['Lilac', 'Teal', 'Navy', 'Straw', [66, 22, 9, 3], 'Pale violet and teal are cool and watery, and a deep navy door holds them down.', 'fresh and watery', 'spas and laundries'],
  ['Sage', 'Terracotta', 'Oxblood', 'Soot', [68, 20, 9, 3], 'Soft green and burnt orange are old friends, and wine-red deepens the door.', 'earthy and kind', 'grocers and plant shops'],
  ['Bone', 'Fuchsia', 'Navy', 'Marigold', [66, 22, 9, 3], 'A white wall pulls pink and navy apart, so both read clearly.', 'neat and cheerful', 'gift shops and stationers'],
  ['Blush', 'Violet', 'Pine', 'Navy', [66, 22, 9, 3], 'Violet and green are the old garden pair, and the pink wall stops it going heavy.', 'rich and a little eccentric', 'antique shops'],
  ['Sky', 'Cobalt', 'Navy', 'Straw', [66, 20, 10, 4], 'Three blues from pale to deep, kept apart by one thin line of pale yellow.', 'cool and clean', 'chandlers and travel agents'],
];
// the three best mixes for each chip, by number in MIXES
const TABLE = {
  Bone: [0, 1, 19], Putty: [3, 8, 22], Ash: [4, 5, 6], Slate: [7, 8, 9], Soot: [2, 10, 11],
  Straw: [13, 14, 15], Marigold: [16, 17, 18], Terracotta: [15, 19, 20], Vermilion: [0, 10, 13], Oxblood: [14, 21, 25],
  Blush: [9, 21, 25], Fuchsia: [2, 22, 31], Lilac: [23, 27, 29], Violet: [5, 27, 32], Navy: [0, 16, 20],
  Sky: [33, 15, 16], Cobalt: [3, 12, 28], Teal: [1, 17, 26], Pine: [19, 22, 24], Sage: [12, 20, 30],
};
