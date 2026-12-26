// Prints the brief of the parts you name: node scripts/brief.mjs <slug> [<slug> …], or all of a library: node scripts/brief.mjs --library colour
const all = (await Promise.all([1, 2, 3, 4, 5].map((n) => import(`../content/plan-${n}.mjs`)))).flatMap((m) => m.default);
const want = process.argv.slice(2);
const list = want[0] === '--library' ? all.filter((p) => p.lib === want[1]) : want.map((s) => all.find((p) => p.slug === s) || { slug: s, missing: true });
for (const p of list) process.stdout.write(`${JSON.stringify(p, null, 1)}\n`);
