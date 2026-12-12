import { describe, expect, it } from 'vitest'
import { layoutDag, fromDiagram, ends } from '../src/dag/layout.js'
import { toDrawio, toSvg, bounds } from '../src/dag/render.js'
import type { Diagram } from '../src/model/diagram'

const box = (id: string, parentId?: string) => ({ id, text: id, x: 0, y: 0, w: 60, h: 20, parentId })
// purpose -> means tree plus two cross links (source = means, target = purpose)
const diagram: Diagram = {
  nodes: [box('root'), box('a', 'root'), box('b', 'root'), box('c', 'a'), box('d', 'c'), box('e', 'b'), box('f', 'e')],
  links: [{ id: 'x0', source: 'c', target: 'b' }, { id: 'x1', source: 'd', target: 'root' }],
}

describe('DAG view layout', () => {
  it('turns tree edges and cross links into one left-to-right edge list', () => {
    const g = fromDiagram(diagram)
    expect(g.edges).toContainEqual({ from: 'b', to: 'c' })
    expect(g.edges).toContainEqual({ from: 'root', to: 'd' })
    expect(g.nodes.find((n: any) => n.id === 'root').kind).toBe('root')
    expect(g.nodes.find((n: any) => n.id === 'a').kind).toBe('main')
  })

  it('keeps the hard rules: no overlap, no line through a box, ends on side midpoints', async () => {
    const res = await layoutDag(fromDiagram(diagram))
    expect(res.metrics.overlaps).toEqual([])
    expect(res.metrics.boxHits).toEqual([])
    expect(res.metrics.offMidpoint).toEqual([])
    const by = Object.fromEntries(res.nodes.map((n: any) => [n.id, n]))
    const r = res.routes.find((x: any) => x.id === 'b->c')
    expect([r.points[0], r.points.at(-1)]).toEqual(ends(by.b, by.c))
  })

  it('exports every node and edge to draw.io with stable ids', async () => {
    const xml = toDrawio(await layoutDag(fromDiagram(diagram)))
    expect(xml.match(/vertex="1"/g)).toHaveLength(7)
    expect(xml.match(/edge="1"/g)).toHaveLength(8)
    expect(xml).toContain('id="e:root-&gt;d"')
  })

  it('assumes no meaning: no arrowheads by default, either end on request, equal 24px margin', async () => {
    const res = await layoutDag(fromDiagram(diagram))
    expect(toSvg(res)).not.toMatch(/marker-(start|end)=/)
    expect(toSvg(res, { arrows: 'from' }).match(/marker-start="url\(#arrow\)"/g)).toHaveLength(8)
    expect(toSvg(res, { arrows: 'to' }).match(/marker-end="url\(#arrow\)"/g)).toHaveLength(8)
    expect(toDrawio(res).match(/startArrow=none;endArrow=none/g)).toHaveLength(8)
    expect(toDrawio(res, { arrows: 'to' }).match(/endArrow=block;endFill=1/g)).toHaveLength(8)
    const b = bounds(res)
    const minX = Math.min(...res.nodes.map((n: any) => n.x), ...res.routes.flatMap((r: any) => r.points.map((q: any) => q.x)))
    expect(minX - b.x).toBe(24)
  })

  it('offers the DDS look as the default and each box\'s own colours as the other look', async () => {
    const res = await layoutDag(fromDiagram(diagram))
    const looks = { a: { fill: '#ffe066', stroke: '#e67700', color: '#111111' } }
    expect(toSvg(res)).not.toMatch(/<rect x="\d[^>]*fill="(?!#fafafa)/)            // 'dds': every box unfilled
    expect(toSvg(res, { looks })).not.toContain('#ffe066')                          // looks are ignored under 'dds'
    const own = toSvg(res, { look: 'source', looks })
    expect(own).toContain('fill="#ffe066" stroke="#e67700"')
    expect(toDrawio(res, { look: 'source', looks })).toContain('fillColor=#ffe066;strokeColor=#e67700')
  })
})
