# Connect an AI tool to MATTER

MATTER is a library of ready-made website parts: menus, backgrounds, buttons, whole page looks. Once an AI tool is connected, you ask for what you want in plain words. The tool picks a part, and the finished file is copied into your project folder by a command the tool runs for you. The tool does not retype the code. If a copy command fails (for example a wrong address), nothing is written and the tool tells you.

This page is for a Mac with Claude Code. Other tools, and a website that is already running: see "For a developer" at the end.

## Before you start (three checks, two minutes)

1. **Node.** Node is a free program that runs MATTER's small helper. Open the Terminal app, type `node --version` and press Enter. If it prints `v20` or any higher number (for example `v22.4.0`), you are fine. If it says "command not found" or a number below 20, install Node from https://nodejs.org (the "LTS" button), then close and reopen Terminal.
2. **Claude Code.** Type `claude --version`. A version number means it is installed.
3. **The MATTER folder.** In Terminal type `cd ` (the letters c, d and a space), drag the MATTER folder from Finder into the Terminal window, and press Enter. Type `ls`. If you see `mcp` and `package.json` in the list, you are in the right folder. Keep this window open for the next step.

## Connect it (once)

In the same Terminal window, paste this and press Enter:

```
claude mcp add --scope user matter -- node "$(pwd)/mcp/server.mjs"
```

Then type `claude mcp list`. The line for `matter` should say Connected. That is all: nothing else has to be running, and it works from any project folder from now on.

## Start Claude Code for your own project

Go to your website's folder: type `cd `, drag your website's folder into Terminal, press Enter. Then paste this whole block (it is one command) and press Enter:

```
D="$(node -p "require('os').tmpdir()")/matter-handover"; mkdir -p "$D" && claude --allowedTools "mcp__matter" "Bash(cp:*)" "Bash(curl:*)" "Bash(mkdir:*)" --add-dir "$D"
```

What this does, in plain words:

- MATTER first saves a finished file in its own folder inside your computer's temp folder. The folder is called `matter-handover`. On a Mac its address looks like `/var/folders/ab/cdef123/T/matter-handover`, and it is different on every computer. The line above finds it for you. To see the address yourself, type `node -p "require('os').tmpdir()"` and add `/matter-handover`. MATTER deletes its old files there after one day.
- Then Claude Code copies the file from there into your project. By itself it will not: the file comes from outside your project. So the line gives permission: `mcp__matter` means "you may use MATTER", `cp`, `curl` and `mkdir` mean "you may copy, download and make folders", and `--add-dir` means "you may read MATTER's folder". The `mkdir -p` at the start makes the folder before Claude Code starts, so it can be included.
- Without that line, Claude Code stops at the first MATTER step ("Claude requested permissions to use mcp__matter__... but you haven't granted it yet") or asks whether it may use the matter tool. Answer Yes, and if it offers a Yes that remembers the answer, take that one. The copy out of the temp folder is refused too. If MATTER is refused, Claude Code may write its own version of the page instead.
- Nothing in your project changes unless you asked for it.

## What to say

Say what you want, in your own words, and where it goes. If the AI does not reach for MATTER by itself, begin with "Use the MATTER library". For example:

- "Use the MATTER library: find me a menu that feels physical, show it to me, then put it in this folder as index.html."
- "Use MATTER: take the finished website iron-pans and save it here."
- "Use MATTER: mix the look of iron-pans with the build of fish-counter and give me the files."
- "Use MATTER: add the awning to my Next.js app, with the title Zorba."

The AI may judge that no part fits and write its own. A good AI says so.

## What happens

1. The tool looks through the library with your words and shows you the choices (with a picture of each, in tools that can show pictures).
2. When you pick, MATTER makes the finished files.
3. The answer starts with one command per file, and the tool runs it. On your own computer the command is `cp` from the `matter-handover` folder. Only what you asked for goes into your project.
4. The code itself is written into the answer only when it is small (12 KB or less). A bigger file is described instead: what it is, how big, on which line the settings and the words stand, which fonts and pictures it needs. To change a word, open the file at that line, or ask again with the new word and take the new file. If your tool cannot run commands, say "give me the code in the answer".
5. MATTER never changes your project by itself.

## The twelve kinds

MATTER sorts every part into one of twelve kinds: type, colour, materials, backgrounds, layout, sections, navigation, controls, imagery, effects, motion, interaction. A whole website is one choice per kind. Some kinds may stay empty; the answer says which. Seven shelves (styles, openings, stories, page changes, pointers, loading screens, website buttons) belong to one of the twelve. The parts for apps have seventeen kinds of their own. All names, words, dates and prices in the parts are examples to replace.

---

# For a developer

## What it is

An MCP server: a small program an AI tool starts and talks to. Two doors, the same tools:

- stdio, `node mcp/server.mjs`: runs on the computer and hands files over through `matter-handover` in the OS temp folder (`cp` commands).
- HTTP, `/mcp` of the running site (`app/mcp/route.ts`): hands files over as plain text downloads at `/code/` (`curl -fSL` commands; `-f` makes curl fail and write nothing when an address is wrong). The addresses in the answers are built from the host that was called, so the dev server on 4400 or 4409 answers with its own addresses. `MATTER_URL` is used only when a call carries no host.

## Other ways to connect

| Tool | What to do |
| --- | --- |
| Claude Code, through a running site | `claude mcp add --scope user --transport http matter http://localhost:4400/mcp` (site started with `npm run dev`) or `http://localhost:4401/mcp` (`npm run build`, then `npm start`). A site built before `app/mcp` existed answers 404 there: build again. |
| Cursor and other tools | In the tool's MCP settings: `{"mcpServers":{"matter":{"command":"node","args":["/full/path/to/matter/mcp/server.mjs"]}}}` or `{"mcpServers":{"matter":{"type":"http","url":"http://localhost:4401/mcp"}}}`. |
| A whole team | The same JSON in a file called `.mcp.json` in the project folder. |
| Windows | The start line above is for Mac and Linux (it uses `$(...)`). Allow the same tools and the temp folder by hand. |

## The tools

- `search_parts` (`words` or `query`, optional `kind`): find parts. Only parts that really match are listed, each with one line on what to do with it (`content/hints.json`); `structuredContent.clearMatch` is false, and the first line says "No clear match", when nothing is clearly about the words. `preview_part`: a picture and the live link. `compare_parts`: two to four side by side; its keyboard line says "pointer only" for a part that only answers the pointer.
- `get_part`: the files of one part (`format` html or react, optional `settings`). A part's name may be written as it comes (`two-words`, `Two Words`, `TwoWords`). `add_part`: the files and the steps to add a part to a plain HTML, Next.js or Vite React project.
- `list_websites`, `get_website`: finished websites. `list_websites` also names MATTER's own pictures, the only ones a website's `words.image` can use (`/assets/pictures/<name>.webp`; a name that does not exist is refused). `pair_websites`: the look of one with the build of another. `assemble_website`: build from choices, or start from a finished website (`from`) and change one thing; the value `"none"` leaves a kind empty on purpose.
- Settings follow one rule in every tool: a colour is six-digit hex (`#c8a14b`; names and `oklch()` are refused with that reason), a range is a number or a numeric string, a toggle is true or false. A part that is worn by a website may carry `worn` values in its meta (docs/MASHUP.md): they are shown as "when a website wears this part" and are never reported as a mistake.
- Every tool that hands over code takes `inline: true` to also write the code into the answer. The files can also be read one by one as MCP resources (`matter://...`); a resource is a whole file (the specification has no slice), and the answers say on which line the words and the settings stand, so take the file by the command and read those lines.
- Nothing of the project is changed. The stdio door does write files, but only into `matter-handover` in the temp folder, so the tools carry the read-only hint for the project's sake, not in the strict sense.

## Limits

- A message is at most 262144 bytes, counted while it is read: over HTTP a longer body is stopped at once (413), over stdio a longer line is skipped and answered with -32600.
- 600 requests a minute for each caller (its `Origin`; tools without one have their own bucket), so a web page open on another localhost port cannot lock your AI tool out. The 429 answer carries the code -32029 and `Retry-After`.
- `Content-Type` must be `application/json` (a charset is fine). Only POST is accepted at `/mcp` (405 and `Allow: POST` for anything else); `/code/` takes GET and HEAD.
- Any loopback `Origin` is let in by design: the connector only answers local names unless `MATTER_ALLOWED_ORIGINS` says more.
- Pages of the site that use the connector: `/connect` (shows real answers of `search_parts`, `add_part` and `pair_websites`) and `/websites` (the pairing; the answer of `pair_websites` links `/websites#pair=<a>+<b>`). Both are described in docs/WEBSITES-SCORE.md; the packed website addresses (`/mix#o=...`) in docs/MASHUP.md.

## Settings

- `MATTER_URL` (for example `https://matter.example`): the public address, used for links and for calls that carry no host. The HTTP door answers only to that address and to local names (more in `MATTER_ALLOWED_ORIGINS`, comma separated). Pictures a page uses are linked from the address that answered; on your own computer keep MATTER running or save the pictures and change the links.
- The "open it in MATTER" link for whole websites appears only when the site has that page (`app/mix/page.tsx`, the fitting room; set `MATTER_WEBSITE_PAGE=/mix` on a host without an `app/` folder). Until then the answers give the packed website text.
- On a host the folders `generated/`, `public/parts/`, `content/` and `lib/` must be deployed with the site. When they are not, every answer says what is missing instead of reporting an empty library.
- `MATTER_ROOT` points `mcp/server.mjs` at another project folder (the tests use it).

## Tests

`node scripts/test-connector.mjs` runs everything in this process. Add `MATTER_URL=http://localhost:4409 MATTER_HTTP_URL=http://localhost:4409` (any running copy that has `/mcp` and `/code/`; the dev site caches `lib/` in memory, so touch `app/data.ts` or test through the stdio door, which reads fresh files) to also call the running site, run its curl commands for real, and check that a wrong address writes no file; that part is skipped when the site was built before the routes existed. `node scripts/test-connector.mjs --stills` makes the pictures for `preview_part`; it needs the site running at `MATTER_URL`.
