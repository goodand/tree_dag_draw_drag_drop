// Cross links (associative lines) are drawn like tree lines: tree colour and width, solid. Arrowheads on tree
// lines are the user's choice (none by default); the editor does not assume what a line means.
// A per-line label is shown only when it says something the others do not; when every cross link carries the
// same label it moves to a single legend instead.
import type { SmmTree } from './xmindLinks'

export interface TreeLineTheme { lineColor: string; lineWidth: number }

export type Arrows = 'none' | 'from' | 'to'

/** themeConfig entries that make associative lines look like tree lines. */
export function unifiedLinkTheme(tree: TreeLineTheme, arrows: Arrows = 'none'): Record<string, unknown> {
  // the marker side is read per level (the theme's root/second/node blocks override a top-level value);
  // 'from' is the parent end of a tree line
  const side = { lineMarkerDir: arrows === 'to' ? 'end' : 'start' }
  return {
    associativeLineColor: tree.lineColor,
    associativeLineWidth: tree.lineWidth,
    associativeLineDasharray: 'none',
    showLineMarker: arrows !== 'none',
    root: side, second: side, node: side,
  }
}

/**
 * The label every cross link shares, or null when there are no cross links or their labels differ
 * (an unlabelled link counts as a different label).
 */
export function sharedLinkLabel(tree: SmmTree): string | null {
  const labels = new Set<string>()
  let count = 0
  const walk = (n: SmmTree): void => {
    for (const to of n.data.associativeLineTargets ?? []) {
      count++
      labels.add(n.data.associativeLineText?.[to] ?? '')
    }
    n.children.forEach(walk)
  }
  walk(tree)
  if (count === 0 || labels.size !== 1) return null
  const [only] = labels
  return only === '' ? null : only
}
