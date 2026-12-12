import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'
import { layoutDag, ends } from '../src/dag/layout.js'
import { toLean } from '../src/dag/lean.js'
import { minimumD3, wolframProgram } from '../tools/dag-layout/bound.mjs'

const graph = (ids: string[], edges: [string, string][]) =>
  ({ nodes: ids.map(id => ({ id })), edges: edges.map(([from, to]) => ({ from, to })) })
const small = graph(['root', 'a', 'b', 'c', 'd', 'e', 'leaf'],
  [['root', 'a'], ['root', 'b'], ['a', 'c'], ['b', 'c'], ['c', 'd'], ['root', 'd'], ['b', 'e'], ['e', 'leaf']])
const clean = (res: any) => {
  expect(res.metrics.overlaps).toEqual([])
  expect(res.metrics.boxHits).toEqual([])
  expect(res.metrics.offMidpoint).toEqual([])
}

describe('layout rules beyond the DAG view defaults', () => {
  it('gives the same layout for the same input', async () => {
    expect((await layoutDag(small)).nodes).toEqual((await layoutDag(small)).nodes)
  })
  it('draws a lone pair horizontal', async () => {
    const res = await layoutDag(small)
    const by = Object.fromEntries(res.nodes.map((n: any) => [n.id, n]))
    expect(res.metrics.pairs.find((p: any) => p.edge === 'e->leaf')).toEqual({ edge: 'e->leaf', horizontal: true })
    expect(by.e.y).toBe(by.leaf.y)
  })
  it('pins a node one column right of another; the backward line joins facing side midpoints', async () => {
    const res = await layoutDag(small, { pins: { d: 'root' } })
    clean(res)
    const by = Object.fromEntries(res.nodes.map((n: any) => [n.id, n]))
    expect(by.d.layer).toBe(by.root.layer + 1)
    const back = res.routes.find((r: any) => r.id === 'c->d')
    expect([back.points[0], back.points.at(-1)]).toEqual(ends(by.c, by.d))
    expect(back.points[0].x).toBe(by.c.x)
  })
  it('keeps every rule with the d3-dag engine', async () => {
    clean(await layoutDag(small, { engine: 'd3dag' }))
    clean(await layoutDag(small, { engine: 'd3dag', pins: { d: 'root' } }))
  })
  it('rejects an edge to an unknown node', async () => {
    await expect(layoutDag(graph(['a'], [['a', 'zz']]))).rejects.toThrow(/unknown node/)
  })
})

describe('crossing lower bound (agent tool)', () => {
  it('finds that K2,2 needs exactly one crossing', async () => {
    const res = await layoutDag(graph(['a', 'b', 'c', 'd'], [['a', 'c'], ['a', 'd'], ['b', 'c'], ['b', 'd']]))
    expect(minimumD3(res)).toBe(1)
    expect(wolframProgram(res).code).toMatch(/^ToExpression\[ImportByteArray\[BaseDecode\["/)
  })
})

// The Lean kernel re-checks the hard rules with its own algorithm; a broken layout must be rejected.
const lean = [join(homedir(), '.elan/bin/lean'), 'lean'].find(p => {
  try { execFileSync(p, ['--version'], { stdio: 'ignore' }); return true } catch { return false }
})
describe.skipIf(!lean)('Lean certificate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dag-lean-'))
  const check = (res: any, name: string): string => {
    const f = join(dir, name + '.lean'); writeFileSync(f, toLean(res, { name }))
    try { execFileSync(lean!, [f], { stdio: 'pipe' }); return '' } catch (e: any) { return String(e.stdout) + String(e.stderr) }
  }
  it('proves a clean layout and names the broken rule of a damaged one', async () => {
    const res = await layoutDag(small, { pins: { d: 'root' } })
    expect(check(res, 'pinned')).toBe('')
    const bad = structuredClone(res); bad.routes[0].points[0].y += 3
    expect(check(bad, 'brokenMidpoint')).toMatch(/onSideMidpoints = true\s+is false/)
    const bad2 = structuredClone(res); bad2.nodes[1] = { ...bad2.nodes[1], y: bad2.nodes[0].y, x: bad2.nodes[0].x }
    expect(check(bad2, 'brokenOverlap')).toMatch(/noOverlap = true\s+is false/)
  }, 120000)
})
