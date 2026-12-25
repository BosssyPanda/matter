# app/map: the board of twelve places (for whoever builds /mix)

One board, 1440 x 822, one set of twelve places. /parts is built on it; /mix uses the same rectangles. Nothing here is a picture: every window runs a part.

## Files
| File | What it is |
|---|---|
| `board.ts` | Pure. Every rectangle: `mapPlace`, `stonePlace`, `OPEN`, `INNER` (inside the open plot), `tilesOf(n)`, and for the fitting room `mixPlace(cell, openCell)` and `MIX_STAGE` (the website's frame, 880 x 556). `cellsOf` turns the kinds into cells. `WAKE` is the order windows wake in. |
| `data.ts` | Server only. `mapData()` reads the registry on every call; inside a kind the best part stands first (the order the registry has). |
| `map.tsx` | /parts: all state (open kind, lineup, address, keyboard, hits). Copy its pattern, not its Stage. |
| `plot.tsx` | One place in all its states (`data-mode` = map, open or stone). Geometry is a style; CSS moves it. |
| `lives.tsx` | The live windows of a plot. One iframe per part, moved between roles by its box: map, main, tile, asleep. A part is loaded once. |
| `stage.tsx` | What stands in an open plot: `StageBack` (under the windows), `StageFront` (name, keys, tile hit areas). |
| `wake.ts` | `Waker`: one window loads at a time, best first, then a pause for idle. Large part -10, tiles -5.., map windows by `wakeRank`. |
| `hits.ts` | `kick` (board, 3 to 9 px, 240 ms, replaces itself), `dust` (60 grains max), `shove` (neighbours), `slam` (drop and hop). |
| `address.ts` | `#type`, `#type/elbow-room`. Open = pushState, swap or other kind = replaceState, Back closes. |
| `column.tsx`, `map.css` | Phone column (under 900 px) and all the board CSS. |

## Rules to keep
- Look is the left edge, Build the bottom, Life the right edge. A kind never changes place.
- Scaling is CSS only: `--k` in map.css (`tan(atan2())`), the bar stays 92 px and is never scaled. `scaleFor()` in board.ts is the same rule for JS.
- Windows are 262 x 157 on the map, 800 x 440 as the large part, tile size from `tilesOf`. Parts are scaled down to fit (`fitIn`), never up.
- Never reload an iframe: change its role (box) instead. Removing it from the list unmounts it; a stone keeps its window asleep (`display:none`).
- Never wake in one block: go through the `Waker`. Hidden or phone layouts pass `awake=false`.
- Movement is `translate`, `scale`, opacity; the plot geometry is a CSS transition of left/top/width/height (400 ms, `--ease`, map.css), so a hit can be timed to its end (`LAND` in map.tsx).
- Newest press wins: everything retargets from where it is; timers are cleared.
- Reduced motion: no transition, no animation, no hits (`calm()` in hits.ts, media query in map.css).

## For /mix
- Use `mixPlace(cell, openCell)` for every kind; it returns `{x,y,w,h,mode}` like `findPlace`. Same-group kinds make room, the others stay.
- The website goes in `MIX_STAGE`. Wrap `Plot`/`Lives` or copy them; give a plot a different body instead of `StageFront`.
- `Plot` takes `place`, `lineup`, `landed`, `home`, `shown`. For a fitting room the "worn" plate replaces the studs.
- Tiles for a kind are `tilesOf(n)` inside `INNER.side`; in /mix the open plot is narrower (244 px): lay tiles out yourself from its width.
- Hits: `kick(board)`, `dust(layer, rect, edges)`, `shove(el, dir)`; direction of the shove is `shoveOf(cell)`.
- Counts that work: 1 part (a panel fills the column), 2 to 3 (tiles + a 150 px panel), 4 to 8 (tiles fill, down to 64 px). Nine or more: add paging.
