// SVG preview and editable draw.io export of a layoutDag() result.
// Nothing here assumes what a line means. Two things are options, chosen by the caller:
//  - arrows: 'none' (default) | 'from' | 'to' — which end of every line carries an arrowhead;
//  - look: 'dds' (default) | 'source'. 'dds' is a look made in diagram-design-system (unfilled boxes, the root and
//    first level told apart by outline and weight); it is the default for convenience only. 'source' draws each
//    box with its own fill, outline and text colour (opts.looks[id]), e.g. the colours of an imported map.
// Always: the canvas is the bounding box of everything drawn plus the same margin (24) on all four sides.
const INK = '#1f2326';
const LINE = '#549688';     // the editor's tree line colour: every relation is drawn alike
const PAPER = '#fafafa';    // unfilled boxes take the canvas colour
const PAD = 24;
const STYLE = {
  root: { stroke: INK, strokeWidth: 2, bold: true },
  main: { stroke: LINE, strokeWidth: 1.4, bold: true },
  default: { stroke: LINE, strokeWidth: 1.2, bold: false },
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const style = n => STYLE[n.kind] ?? STYLE.default;
// fill / outline / text colour of one box under the chosen look
const paint = (n, look, looks) => { const s = style(n), own = look === 'source' ? looks?.[n.id] : null;
  return { fill: own?.fill ?? PAPER, stroke: own?.stroke ?? s.stroke, text: own?.color ?? INK, strokeWidth: s.strokeWidth, bold: s.bold }; };

export function bounds({ nodes, routes }) {
  const xs = [...nodes.flatMap(n => [n.x, n.x + n.w]), ...routes.flatMap(r => r.points.map(q => q.x))];
  const ys = [...nodes.flatMap(n => [n.y, n.y + n.h]), ...routes.flatMap(r => r.points.map(q => q.y))];
  const x = Math.min(...xs) - PAD, y = Math.min(...ys) - PAD;
  return { x, y, w: Math.max(...xs) + PAD - x, h: Math.max(...ys) + PAD - y };
}

export function toSvg(res, { dots = false, arrows = 'none', look = 'dds', looks } = {}) {
  const { nodes, routes } = res;
  const b = bounds(res);
  return [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" font-family="Apple SD Gothic Neo, sans-serif" role="img">`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">` +
      `<path d="M0,0 L10,5 L0,10 z" fill="${LINE}"/></marker></defs>`,
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${PAPER}"/>`,
    ...routes.map(r => `<polyline fill="none" stroke="${LINE}" stroke-width="1.3"${arrows === 'from' ? ' marker-start="url(#arrow)"' : arrows === 'to' ? ' marker-end="url(#arrow)"' : ''} points="${r.points.map(q => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ')}"/>`),
    ...nodes.map(n => { const s = paint(n, look, looks);
      return `<rect x="${n.x}" y="${n.y.toFixed(1)}" width="${n.w}" height="${n.h}" rx="6" fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.strokeWidth}"/>` +
        `<text x="${n.x + n.w / 2}" y="${(n.y + n.h / 2 + 4.5).toFixed(1)}" font-size="12.5" text-anchor="middle" fill="${s.text}"${s.bold ? ' font-weight="700"' : ''}>${esc(n.label)}</text>`; }),
    ...(dots ? routes.flatMap(r => [r.points[0], r.points.at(-1)]).map(q => `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="2.6" fill="#c0392b"/>`) : []),
    '</svg>'].join('\n');
}

// cell ids are the node ids, edge ids are "e:<from>-><to>", so an edited file can be diffed back by id
export function toDrawio({ nodes, routes }, { name = 'dag', arrows = 'none', look = 'dds', looks } = {}) {
  const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
  const cells = ['<mxCell id="0"/><mxCell id="1" parent="0"/>'];
  for (const n of nodes) { const s = paint(n, look, looks);
    cells.push(`<mxCell id="${esc(n.id)}" value="${esc(n.label)}" style="rounded=1;whiteSpace=wrap;html=1;fontFamily=Apple SD Gothic Neo;fontSize=11;fillColor=${s.fill === PAPER ? 'none' : s.fill};strokeColor=${s.stroke};strokeWidth=${s.strokeWidth};fontColor=${s.text};${s.bold ? 'fontStyle=1;' : ''}" vertex="1" parent="1"><mxGeometry x="${n.x}" y="${n.y.toFixed(1)}" width="${n.w}" height="${n.h}" as="geometry"/></mxCell>`); }
  for (const r of routes) {
    const back = byId[r.to].x < byId[r.from].x;
    const port = back ? 'exitX=0;exitY=0.5;entryX=1;entryY=0.5;' : 'exitX=1;exitY=0.5;entryX=0;entryY=0.5;';
    const wp = r.points.slice(1, -1).map(q => `<mxPoint x="${q.x.toFixed(1)}" y="${q.y.toFixed(1)}"/>`).join('');
    const heads = arrows === 'from' ? 'startArrow=block;startFill=1;endArrow=none;' : arrows === 'to' ? 'startArrow=none;endArrow=block;endFill=1;' : 'startArrow=none;endArrow=none;';
    cells.push(`<mxCell id="e:${esc(r.id)}" value="" style="rounded=0;html=1;${heads}strokeColor=${LINE};strokeWidth=1.3;${port}" edge="1" parent="1" source="${esc(r.from)}" target="${esc(r.to)}"><mxGeometry relative="1" as="geometry">${wp ? `<Array as="points">${wp}</Array>` : ''}</mxGeometry></mxCell>`);
  }
  return `<mxfile host="dag-layout"><diagram id="dag" name="${esc(name)}"><mxGraphModel grid="1" gridSize="10" arrows="1"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
}
