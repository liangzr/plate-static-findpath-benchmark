# PlateStatic findPath Optimization Benchmark

Standalone benchmark to measure the performance impact of [PR #4903](https://github.com/udecode/plate/pull/4903) — passing pre-computed paths through the PlateStatic component tree instead of calling `editor.api.findPath()` per node.

## Problem

`PlateStatic`'s `Children` component calls `editor.api.findPath(child)` for every node. `findPath` walks up the tree via a WeakMap, creating O(n × depth) traversals. For n nodes with `pipeInjectNodeProps` also calling `findPath`, overall complexity is **O(n²)**.

## Quick Start

```bash
pnpm install
pnpm bench
```

## What It Measures

- **Paragraph-only plugin**: Isolates `findPath` overhead (1 plugin, flat paragraphs)
- **Full base plugins**: 30 standard `@platejs/*` base plugins with minimal component overrides

Test sizes range from 12 nodes (small) to 3,744 nodes (2x-flat-p).

## Environment

- Bare Node.js — no Next.js, no webpack, no transpilePackages
- `React.renderToString()` for SSR simulation
- 20 iterations per test point after warmup

## Comparing Before/After

To compare the unpatched vs patched `@platejs/core`:

```bash
# 1. Run with current (unpatched) version
pnpm bench > before.txt

# 2. Install patched version from PR branch
pnpm add @platejs/core@npm:@platejs/core@latest  # or link to local build
pnpm bench > after.txt

# 3. Compare
diff before.txt after.txt
```
