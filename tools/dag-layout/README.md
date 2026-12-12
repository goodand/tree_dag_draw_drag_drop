# dag-layout

Lays out a DAG left→right and writes an SVG preview plus an editable draw.io file. It
is the editor's auto layout. The same code (`src/dag/`) runs in the DAG view and in this CLI.

```bash
node tools/dag-layout/cli.mjs graph.json out/base --pin '우수한 것의 기준=기준' --title 'J-5' --dots
```

## Input

The input is `{ "nodes": [{ "id", "label"?, "kind"? }], "edges": [{ "from", "to" }] }`.

- `from` is drawn left of `to`.
- `kind` can be `root` or `main`; each draws with its own outline weight.
- A tree export with `nodes[].parentId` and `links` is also accepted. It is converted with `fromTreeDiagram`.

## Output

| File | Contents |
|---|---|
| `out/base.svg` | Preview |
| `out/base.drawio` | Editable file for draw.io |
| `out/base.json` | Positions and metrics |
| `out/base.lean` | Lean 4 certificate of the hard rules; `lean out/base.lean` proves them or names the broken one |

In the draw.io file, each cell id is the node id and each line id is `e:<from>-><to>`.
An edited file can therefore be compared back by id.

## Rules

Each rule came from a human decision made while comparing mockups.

| Rule | Where it comes from |
|---|---|
| One left-aligned column per depth | J-4 |
| Line ends on box side midpoints; backward lines join the facing sides | DDS `UX-RECTANGLE-SIDE-MIDPOINT-20261015`, J-5 |
| No box overlap, no line through a box | I-3 |
| Visible bends first, then crossings | user's annotated screenshots (G, H) |
| Lone pairs drawn horizontal | J-3 |
| `--pin A=B` puts A one column right of B | J-5 ('우수한 것의 기준' at shortest-path depth) |

The steps themselves are documented at the top of `src/dag/layout.js`.

## Tests and dependencies

- Tests: `npx vitest run` (`tests/dagLayout.test.ts`, `tests/dagTools.test.ts`)
- Engines:
  - elkjs 0.12.0 (npm, EPL-2.0). Always assigns the columns.
  - `--engine d3dag`: d3-dag 1.2.2 (npm, MIT). Orders each column with exact crossing minimisation and sets vertical positions with network simplex.

## For agents: is the crossing count already minimal?

`bound.mjs` checks a layout made by `cli.mjs`. It computes the smallest number of
crossings any order inside the layout's own columns can reach (exact integer program,
d3-dag `decrossOpt`) and compares it with the layout's count.

```bash
node tools/dag-layout/bound.mjs out/base.json                        # exit 0 = optimal, 1 = can improve
node tools/dag-layout/bound.mjs out/base.json --wolfram              # also prints wolfram.code
node tools/dag-layout/bound.mjs out/base.json --check-wolfram '{"min":3}'
```

For an independent second solver, pass `wolfram.code` unchanged to the Wolfram MCP
(`WolframLanguageEvaluator`). It returns `{"min": n}`; feed that back with `--check-wolfram`.
The bound holds only for the layout's columns: a different column assignment may do better.
This is a tool for agents to decide whether further optimisation is worth running.
It is not something a person needs to read.
