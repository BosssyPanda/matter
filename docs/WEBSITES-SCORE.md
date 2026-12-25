# Websites score: finished websites, pairing two, award winners, and the AI door

Picked by the founder on 24 December at 00:42 from pictures of three versions: **/websites = version 1, The levers, with the winners page of version 2 (Taken apart). /connect = version 2, the big sentence.** Sketches: `.cache/world/sites-1/` (websites.html: finished, pairing) and `.cache/world/sites-2/` (websites.html: winners; connect.html). Pictures: `/Users/ps/Desktop/Desktop - David T (2)/MATTER/choices/Websites 1 The levers - finished.jpg`, `… - pairing.jpg`, `… - pairing after.jpg`, `Websites 2 Taken apart - winners.jpg`, `Websites 2 Taken apart - connect.jpg`. What they saw is what they get, only better.

The founder's words: "When we create future websites, we can go to this library, look at the existing websites and pair them up together." · "Also a live connector (MCP) that AI tools plug into." · existing websites = finished ones made in MATTER, plus award winners to look at (linked, never copied). · "Make things more clear and be more open, so it's easy to use for a brand new person, including vibe coders." · "This website should be spectacle."

## `/websites`: one address, three views
Three keys at the right end of the bar: **Finished · Pair · Winners**. The address follows (`/websites`, `/websites#pair=<a>+<b>`, `/websites#winners/<slug>`), Back works. Base size 1440x900, right from 1280x720 to 1920x1080, each view fits one screen on a computer; below 900 px one simple column.

**Finished.** First line: *Finished websites, made of our parts.* All websites of `content/websites.json` (3 today, 6 soon) hang on the wall as heavy framed slabs of different sizes, every one the real live website (`public/wear.html`), largest first, one awake at a time beside the largest, the others wake when pointed at. Under each: its name, one short plain line (from the file), and three keys: **Look** (fills the window at real size, one key and Escape bring the wall back), red **Wear it** (to `/mix` with this website on), **Pair** (first press = A, second = B; then a red key *Pair these two* slams up from below).

**Pair.** First line: *Throw a lever. That piece comes from the other website.* A stands left, B right, both live and small; the new website stands large in the middle on the steel frame, live. Under them twelve levers in the order Look, Build, Life, each on the finish of its kind, with the kind's name, A and B, and the name of the part it gives. Throw a lever (click, drag, arrow keys): the handle slams over with weight, and in the same moment the website in the middle changes as a wave from that side (the engine does it: `pair()` in `lib/outfit.mjs`, message `wear:set` with `at`). The website that gives the piece is hit too, so everybody sees where it came from. If the change is out of view, the website scrolls to it. Keys: *All from A*, *All from B*, red **Wear it**, **Take the code** (the frame turns over, as in `/mix`; reuse its view). Other websites for A and B can be chosen from the names under them.
The words on the page come from A; one key *Words from B*.

**Winners.** First line: *Award winners. Look, then take our part that does the same.* One site at a time: its name enormous, cut into the wall, falling in with a hit when you go on; the award and who made it; what it does best; one thing to try there; red **Go to the site** (new tab), **See the proof** (the award page). In the middle our own live part that does the same, with its kinds as keys and *Wear it*. At the right the list of all names, Back and Next; arrow keys go through them. No picture, mark or text of the other site is ever shown: only its name and our own words. A plain line says: *Not made by us. We only link to them.*

## `/connect`: the AI door
Everything on one screen: the big sentence cut into the wall (*Your AI tool can look through MATTER and fetch any part.*), the address in one long black slab with a red **Copy it**, one line that says it works only on this computer until MATTER is published, and what to do with the address in three tools (Claude Code, Cursor, any other), each one short line to copy. *Say one of these to your tool*: five sentences as slabs; press one and it drives in: in the middle the real answer of the connector (asked live from `/mcp`), at the right what comes out of it, live. The code name of the tool stands small behind the answer, never on the slab.
What is not known by a newcomer is explained in the same line (*MCP is the plug your AI tool uses*).

## Faults of the sketches to leave behind
- Levers that say *Nothing* or *Neither has one* although the website clearly has colours and a layout: say **Its own** (own colours, own layout), and if both are the same, the lever is thrown anyway and says so.
- *Backgrounds* too wide for its lever; first lines touching the shadow of the bar; words without a plate on terrazzo or granite; three grey boxes under each other that look alike; code names (ADD_PART, pair_websites) for a newcomer; an empty black slot at the bottom of the connect page; big empty wall between slabs; text on the press-key running into the next key.
- The blue empty wall of the shutter menu on the shop website (the part is being repaired).
- Shadows that lie across text.

## Speed
At most two live websites run at once besides the one in the middle; the rest stand still until pointed at. A lever answers within 100 ms, whole change within 800 ms. Our own script under 120 KB zipped for each page.

## Proof
Film: finished → look → pair → five levers, one after another → wear it. Winners: four names one after another. Connect: copy, two sentences. Pictures of every state at 1440x900, one at 1280 and 1920, one phone picture of each page. Keyboard walk, reduced motion, console clean.
