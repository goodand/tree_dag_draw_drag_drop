// Agent tool: is a layout's crossing count the minimum for its columns?
//
//   node tools/dag-layout/bound.mjs <layout.json>                  -> JSON report (exact minimum via d3-dag ILP)
//   node tools/dag-layout/bound.mjs <layout.json> --wolfram        -> also prints a Wolfram Language expression;
//        pass it unchanged to the Wolfram MCP (WolframLanguageEvaluator); it returns {"min": n}
//   node tools/dag-layout/bound.mjs <layout.json> --check-wolfram '{"min": n}'  -> compares the two solvers
//
// <layout.json> is the .json written by cli.mjs. Model: every line is cut into one item per column it spans (its
// two boxes plus one pass-through item per skipped column); x[a,b] = 1 when a is above b; two line pieces between
// the same two columns cross exactly when their order flips. Any straight-line drawing with these columns induces
// such an order at each column, so the minimum is a lower bound on the drawn crossings. Exit code: 0 when the
// layout reaches the bound (or the solvers agree), 1 when it does not, 2 on bad input.
import { readFileSync } from 'node:fs';
import * as D3 from 'd3-dag';
import { gzipSync } from 'node:zlib';


export function pieces(layout) {
  const L = Object.fromEntries(layout.nodes.map(n => [n.id, n.layer]));
  const cols = {}; for (const n of layout.nodes) (cols[n.layer] ??= []).push(n.id);
  const segs = [];
  for (const r of layout.routes) {
    const fwd = L[r.from] < L[r.to], [left, right] = fwd ? [r.from, r.to] : [r.to, r.from];
    const a = L[left], b = L[right];
    const chain = [left];
    for (let c = a + 1; c < b; c++) { const id = `~${r.id}@${c}`; cols[c].push(id); chain.push(id); }
    chain.push(right);
    chain.slice(1).forEach((v, i) => segs.push([a + i, chain[i], v]));
  }
  return { cols, segs };
}

// exact minimum with d3-dag's decrossOpt (integer program, javascript-lp-solver)
export function minimumD3(layout) {
  const L = Object.fromEntries(layout.nodes.map(n => [n.id, n.layer]));
  const g = D3.graphConnect().sourceId(e => e.from).targetId(e => e.to)(layout.routes.map(r => ({ from: r.from, to: r.to })));
  let ordered;
  const layering = gg => { let mx = 0; for (const n of gg.nodes()) { n.y = L[n.data]; mx = Math.max(mx, n.y); } return mx; };
  const opt = D3.decrossOpt().check('slow');
  D3.sugiyama().layering(layering).decross(layers => { opt(layers); ordered = layers; }).coord(D3.coordSimplex()).nodeSize(() => [28, 100])(g);
  let c = 0;
  for (let i = 0; i + 1 < ordered.length; i++) {
    const pos = new Map(ordered[i + 1].map((s, j) => [s, j])); const s = [];
    ordered[i].forEach((u, a) => { for (const v of u.children()) if (pos.has(v)) s.push([a, pos.get(v)]); });
    for (let x = 0; x < s.length; x++) for (let y = x + 1; y < s.length; y++) if ((s[x][0] - s[y][0]) * (s[x][1] - s[y][1]) < 0) c++;
  }
  return c;
}

// the same integer program as Wolfram Language (independent solver); compressed so it fits one MCP call
export function wolframProgram(layout) {
  const { cols, segs } = pieces(layout);
  const idx = new Map(), cons = [];
  const x = (a, b) => { if (idx.has(`${a}\u0000${b}`)) return `x[${idx.get(`${a}\u0000${b}`)}]`;
    if (idx.has(`${b}\u0000${a}`)) return `(1 - x[${idx.get(`${b}\u0000${a}`)}])`;
    idx.set(`${a}\u0000${b}`, idx.size); return `x[${idx.size - 1}]`; };
  for (const items of Object.values(cols)) {
    const it = [...items].sort();
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) x(it[i], it[j]);
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) for (let k = j + 1; k < it.length; k++) {
      const t = `${x(it[i], it[j])} + ${x(it[j], it[k])} - ${x(it[i], it[k])}`; cons.push(`${t} <= 1`, `${t} >= 0`); }
  }
  let ny = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const [c1, u1, v1] = segs[i], [c2, u2, v2] = segs[j];
    if (c1 !== c2 || u1 === u2 || v1 === v2) continue;
    const y = `y[${ny++}]`;
    cons.push(`${y} >= ${x(u1, u2)} + ${x(v2, v1)} - 1`, `${y} >= ${x(u2, u1)} + ${x(v1, v2)} - 1`);
  }
  const nx = idx.size;
  const bounds = [...Array(nx).keys()].map(i => `0 <= x[${i}] <= 1`).concat([...Array(ny).keys()].map(i => `0 <= y[${i}] <= 1`));
  const wl = `Module[{sol}, sol = LinearOptimization[${[...Array(ny).keys()].map(i => `y[${i}]`).join(' + ') || '0'}, {${cons.concat(bounds).join(', ')}}, ` +
    `Join[Table[x[i] \\[Element] Integers, {i, 0, ${nx - 1}}], Table[y[i] \\[Element] Integers, {i, 0, ${Math.max(ny - 1, 0)}}]]]; ` +
    `ExportString[<|"min" -> Total[Table[y[i], {i, 0, ${Math.max(ny - 1, 0)}}] /. sol]|>, "RawJSON"]]`;
  const b64 = gzipSync(Buffer.from(wl), { level: 9 }).toString('base64');
  return { variables: nx + ny, constraints: cons.length, code: `ToExpression[ImportByteArray[BaseDecode["${b64}"], {"GZIP", "Text"}]]` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  let layout;
  try { layout = JSON.parse(readFileSync(args[0], 'utf8')); if (!layout.nodes || !layout.routes || !layout.metrics) throw new Error('not a cli.mjs layout .json'); }
  catch (e) { console.error(`usage: bound.mjs <layout.json> [--wolfram | --check-wolfram '{"min": n}']\n${e.message}`); process.exit(2); }
  const minimum = minimumD3(layout), crossings = layout.metrics.crossings;
  const report = { crossings, minimum, solver: 'd3-dag decrossOpt (javascript-lp-solver)', optimal: crossings === minimum,
    note: 'minimum over all orders within the layout\'s own columns; another column assignment may do better' };
  if (args.includes('--wolfram')) Object.assign(report, { wolfram: wolframProgram(layout), next: 'pass wolfram.code unchanged to the Wolfram MCP, then rerun with --check-wolfram <its JSON>' });
  const k = args.indexOf('--check-wolfram');
  if (k >= 0) { const w = JSON.parse(args[k + 1]).min; Object.assign(report, { wolframMinimum: w, solversAgree: w === minimum }); }
  console.log(JSON.stringify(report, null, 1));
  process.exit(report.solversAgree === false || !report.optimal ? 1 : 0);
}
