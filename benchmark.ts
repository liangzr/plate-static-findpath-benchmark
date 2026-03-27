/**
 * PlateStatic findPath Optimization Benchmark
 *
 * Measures the performance impact of passing pre-computed paths through the
 * PlateStatic component tree instead of calling editor.api.findPath() per node.
 *
 * Related PR: https://github.com/udecode/plate/pull/4903
 *
 * Usage:
 *   pnpm bench            # Run full benchmark (current installed version)
 *   pnpm bench --compare  # Run before/after comparison (requires patched version)
 */
import { performance } from 'node:perf_hooks'
import * as React from 'react'
import { renderToString } from 'react-dom/server'

// Core
import { BaseParagraphPlugin } from '@platejs/core'
import { PlateStatic, createStaticEditor } from '@platejs/core/static'
import {
  BaseBlockquotePlugin,
  BaseBoldPlugin,
  BaseCodePlugin,
  BaseH1Plugin,
  BaseH2Plugin,
  BaseH3Plugin,
  BaseH4Plugin,
  BaseH5Plugin,
  BaseH6Plugin,
  BaseHighlightPlugin,
  BaseHorizontalRulePlugin,
  BaseItalicPlugin,
  BaseStrikethroughPlugin,
  BaseSubscriptPlugin,
  BaseSuperscriptPlugin,
  BaseUnderlinePlugin,
} from '@platejs/basic-nodes'
import {
  BaseCodeBlockPlugin,
  BaseCodeLinePlugin,
  BaseCodeSyntaxPlugin,
} from '@platejs/code-block'
import { BaseLinkPlugin } from '@platejs/link'
import {
  BaseFilePlugin,
  BaseImagePlugin,
  BaseMediaEmbedPlugin,
  BaseVideoPlugin,
} from '@platejs/media'
import {
  BaseTableCellHeaderPlugin,
  BaseTableCellPlugin,
  BaseTablePlugin,
  BaseTableRowPlugin,
} from '@platejs/table'
import { BaseIndentPlugin } from '@platejs/indent'
import { BaseListPlugin } from '@platejs/list'
// @platejs/math excluded — imports katex CSS which fails in bare Node.js
// import { BaseEquationPlugin, BaseInlineEquationPlugin } from '@platejs/math'

const el = React.createElement
const ITERATIONS = 20

// ============================================================
// Minimal UI components (plain HTML elements, no styling deps)
// ============================================================
function ParagraphEl({ children, element, ...p }: any) {
  return el('p', p, children)
}
function BlockquoteEl({ children, ...p }: any) {
  return el('blockquote', p, children)
}
function CodeBlockEl({ children, ...p }: any) {
  return el('pre', p, el('code', null, children))
}
function CodeLineEl({ children, ...p }: any) {
  return el('div', p, children)
}
function LinkEl({ children, element, ...p }: any) {
  return el('a', { ...p, href: element?.url }, children)
}
function ImageEl({ children, element, ...p }: any) {
  return el(
    'div',
    p,
    el('img', { src: element?.url, alt: '', style: { maxWidth: '100%' } }),
    children
  )
}
function VideoEl({ children, element, ...p }: any) {
  return el('div', p, el('video', { src: element?.url, controls: true }), children)
}
function MediaEmbedEl({ children, element, ...p }: any) {
  return el(
    'div',
    p,
    el('iframe', { src: element?.url, style: { width: '100%', height: 400 } }),
    children
  )
}
function TableEl({ children, ...p }: any) {
  return el('table', p, el('tbody', null, children))
}
function TableRowEl({ children, ...p }: any) {
  return el('tr', p, children)
}
function TableCellEl({ children, ...p }: any) {
  return el('td', p, children)
}
function TableHeaderCellEl({ children, ...p }: any) {
  return el('th', p, children)
}
function HrEl({ children, ...p }: any) {
  return el('div', p, el('hr'), children)
}
// Math/equation excluded (katex CSS import fails in bare Node.js)

// ============================================================
// Plugin + component configuration
// ============================================================
const fullBasePlugins = [
  BaseParagraphPlugin,
  BaseBlockquotePlugin,
  BaseH1Plugin,
  BaseH2Plugin,
  BaseH3Plugin,
  BaseH4Plugin,
  BaseH5Plugin,
  BaseH6Plugin,
  BaseBoldPlugin,
  BaseItalicPlugin,
  BaseUnderlinePlugin,
  BaseStrikethroughPlugin,
  BaseCodePlugin,
  BaseSubscriptPlugin,
  BaseSuperscriptPlugin,
  BaseHighlightPlugin,
  BaseCodeBlockPlugin,
  BaseCodeLinePlugin,
  BaseCodeSyntaxPlugin,
  BaseLinkPlugin,
  BaseImagePlugin,
  BaseVideoPlugin,
  BaseFilePlugin,
  BaseMediaEmbedPlugin,
  BaseTablePlugin,
  BaseIndentPlugin,
  BaseListPlugin,
  BaseHorizontalRulePlugin,
]

const staticComponents: Record<string, any> = {
  [BaseParagraphPlugin.key]: ParagraphEl,
  [BaseBlockquotePlugin.key]: BlockquoteEl,
  [BaseBoldPlugin.key]: ({ children, ...p }: any) => el('strong', p, children),
  [BaseItalicPlugin.key]: ({ children, ...p }: any) => el('em', p, children),
  [BaseUnderlinePlugin.key]: ({ children, ...p }: any) => el('u', p, children),
  [BaseStrikethroughPlugin.key]: ({ children, ...p }: any) => el('s', p, children),
  [BaseCodePlugin.key]: ({ children, ...p }: any) => el('code', p, children),
  [BaseSubscriptPlugin.key]: ({ children, ...p }: any) => el('sub', p, children),
  [BaseSuperscriptPlugin.key]: ({ children, ...p }: any) => el('sup', p, children),
  [BaseHighlightPlugin.key]: ({ children, ...p }: any) =>
    el('mark', p, children),
  [BaseH1Plugin.key]: ({ children, ...p }: any) => el('h1', p, children),
  [BaseH2Plugin.key]: ({ children, ...p }: any) => el('h2', p, children),
  [BaseH3Plugin.key]: ({ children, ...p }: any) => el('h3', p, children),
  [BaseH4Plugin.key]: ({ children, ...p }: any) => el('h4', p, children),
  [BaseH5Plugin.key]: ({ children, ...p }: any) => el('h5', p, children),
  [BaseH6Plugin.key]: ({ children, ...p }: any) => el('h6', p, children),
  [BaseCodeBlockPlugin.key]: CodeBlockEl,
  [BaseCodeLinePlugin.key]: CodeLineEl,
  [BaseCodeSyntaxPlugin.key]: ({ children, ...p }: any) =>
    el('span', p, children),
  [BaseLinkPlugin.key]: LinkEl,
  [BaseImagePlugin.key]: ImageEl,
  [BaseVideoPlugin.key]: VideoEl,
  [BaseFilePlugin.key]: ({ children, ...p }: any) =>
    el('div', p, '[file]', children),
  [BaseMediaEmbedPlugin.key]: MediaEmbedEl,
  [BaseTablePlugin.key]: TableEl,
  [BaseTableRowPlugin.key]: TableRowEl,
  [BaseTableCellPlugin.key]: TableCellEl,
  [BaseTableCellHeaderPlugin.key]: TableHeaderCellEl,
  [BaseHorizontalRulePlugin.key]: HrEl,
}

// ============================================================
// Test data generators
// ============================================================
function genParagraphs(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    type: 'p',
    children: [
      { text: `Paragraph ${i + 1} with some text content for realistic sizing.` },
    ],
  }))
}

function countNodes(nodes: any[]): number {
  let count = 0
  for (const node of nodes) {
    count++
    if (node.children && Array.isArray(node.children)) {
      count += countNodes(node.children)
    }
  }
  return count
}

// ============================================================
// Statistics
// ============================================================
function stats(timings: number[]) {
  const sorted = [...timings].sort((a, b) => a - b)
  const sum = sorted.reduce((a, b) => a + b, 0)
  return {
    avg: +(sum / timings.length).toFixed(2),
    p50: +sorted[Math.floor(sorted.length * 0.5)].toFixed(2),
    p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
  }
}

// ============================================================
// Benchmark runner
// ============================================================
const sizes = [
  { paragraphs: 6, label: 'small' },
  { paragraphs: 22, label: 'medium' },
  { paragraphs: 111, label: 'large' },
  { paragraphs: 468, label: 'complex' },
  { paragraphs: 936, label: 'flat-p' },
  { paragraphs: 1872, label: '2x-flat-p' },
]

async function main() {
  console.log('PlateStatic SSR Benchmark')
  console.log('=========================')
  console.log(`Node.js ${process.version}`)
  console.log(`Iterations: ${ITERATIONS} (after warmup)`)
  console.log(`Plugins: ${fullBasePlugins.length} base plugins`)
  console.log(`Components: ${Object.keys(staticComponents).length} component overrides`)
  console.log()

  // ---- Paragraph-only (isolates findPath overhead) ----
  console.log('## PlateStatic — paragraph-only plugin')
  console.log()
  console.log(
    '| Preset | Nodes | Avg (ms) | P50 (ms) | P95 (ms) |'
  )
  console.log(
    '|--------|------:|--------:|--------:|--------:|'
  )

  for (const { paragraphs, label } of sizes) {
    const content = genParagraphs(paragraphs)
    const nodeCount = countNodes(content)

    // Warmup
    const warmEd = createStaticEditor({ value: content })
    renderToString(el(PlateStatic, { editor: warmEd } as any))

    const timings: number[] = []
    for (let i = 0; i < ITERATIONS; i++) {
      const t0 = performance.now()
      const ed = createStaticEditor({ value: content })
      renderToString(el(PlateStatic, { editor: ed } as any))
      timings.push(performance.now() - t0)
    }

    const s = stats(timings)
    console.log(
      `| ${label} | ${nodeCount} | ${s.avg} | ${s.p50} | ${s.p95} |`
    )
  }

  console.log()

  // ---- Full plugins ----
  console.log('## PlateStatic — full base plugins')
  console.log()
  console.log(
    '| Preset | Nodes | Avg (ms) | P50 (ms) | P95 (ms) |'
  )
  console.log(
    '|--------|------:|--------:|--------:|--------:|'
  )

  for (const { paragraphs, label } of sizes) {
    const content = genParagraphs(paragraphs)
    const nodeCount = countNodes(content)

    // Warmup
    const warmEd = createStaticEditor({
      value: content,
      plugins: fullBasePlugins,
      override: { components: staticComponents },
    })
    renderToString(el(PlateStatic, { editor: warmEd } as any))

    const timings: number[] = []
    for (let i = 0; i < ITERATIONS; i++) {
      const t0 = performance.now()
      const ed = createStaticEditor({
        value: content,
        plugins: fullBasePlugins,
        override: { components: staticComponents },
      })
      renderToString(el(PlateStatic, { editor: ed } as any))
      timings.push(performance.now() - t0)
    }

    const s = stats(timings)
    console.log(
      `| ${label} | ${nodeCount} | ${s.avg} | ${s.p50} | ${s.p95} |`
    )
  }

  console.log()
  console.log('Done.')
}

main().catch(console.error)
