// node tools/dag-layout/cli.mjs <graph.json> <out-base> [--pin A=B ...] [--elk key=value ...] [--engine elk|d3dag] [--title T] [--dots]
//   graph.json: { nodes: [{ id, label?, kind? }], edges: [{ from, to }] } or a *.diagram.json tree export.
//   Writes <out-base>.svg, <out-base>.drawio, <out-base>.json (positions + metrics) and <out-base>.lean (rule certificate).
import { readFileSync, writeFileSync } from 'node:fs';
import { layoutDag, fromTreeDiagram } from '../../src/dag/layout.js';
import { toSvg, toDrawio } from '../../src/dag/render.js';
import { toLean } from '../../src/dag/lean.js';

const args = process.argv.slice(2);
const [inp, outBase] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.match(/^--(pin|elk|engine|title)$/));
if (!inp || !outBase) { console.error('usage: cli.mjs <graph.json> <out-base> [--pin A=B] [--title T] [--dots]'); process.exit(2); }
const pins = {}, elkOptions = {}; let title = '', engine = 'elk';
args.forEach((a, i) => { if (a === '--pin') { const [k, v] = args[i + 1].split('='); pins[k] = v; } if (a === '--elk') { const [k, v] = args[i + 1].split('='); elkOptions[k] = v; } if (a === '--title') title = args[i + 1]; if (a === '--engine') engine = args[i + 1]; });
const raw = JSON.parse(readFileSync(inp, 'utf8'));
const graph = raw.links ? fromTreeDiagram(raw) : raw;
const res = await layoutDag(graph, { pins, elkOptions, engine });
writeFileSync(outBase + '.svg', toSvg(res, { title, dots: args.includes('--dots') }));
writeFileSync(outBase + '.drawio', toDrawio(res, { name: title || 'dag' }));
writeFileSync(outBase + '.json', JSON.stringify(res, null, 1));
writeFileSync(outBase + '.lean', toLean(res, { name: title || 'layout' }));   // check with: lean <out-base>.lean
const m = res.metrics;
console.log(`columns ${m.columns} · bends ${m.bends} · crossings ${m.crossings} · boxHits ${m.boxHits.length} · overlaps ${m.overlaps.length} · size ${Math.round(m.width)}x${Math.round(m.height)}`);
