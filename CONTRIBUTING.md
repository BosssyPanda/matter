# Add to MATTER

**Without this repository:** open https://matter-parts.vercel.app/everyone/add, paste a part, press "Add it for everyone". No account. It is online at once, in the place for parts from everyone.

**Into the library:** these parts stand beside the others, the fitting room wears them and AI tools can take them, so each one is checked.

1. Read `docs/PART-CONTRACT.md` for a part of a website, `docs/APP-CONTRACT.md` for a part of an app, and `docs/QUALITY-BAR.md` for both.
2. Make the folder `parts/<kind>/<name>/`.
3. Run `node scripts/check.mjs <kind>/<name>` until it says PASS, and look at the pictures it writes to `.cache/look/`.
4. Open a pull request with one of those pictures in it.

A part has to be your own work, has to stand by itself without loading anything from elsewhere, and is given under the MIT licence. No real companies, people or numbers that somebody could take for true: samples say that they are samples.
