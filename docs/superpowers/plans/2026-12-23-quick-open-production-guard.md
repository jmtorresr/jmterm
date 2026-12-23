# Quick open and production guard Implementation Plan

**Goal:** Open any bookmark from the keyboard, and confirm before a command reaches several terminals when one is production.

**Architecture:** Two dependency-free modules in `src/client/common` hold the rules and are unit tested. Thin React components and store methods use them.

**Spec:** `docs/superpowers/specs/2026-12-23-quick-open-production-guard-design.md`

## Global Constraints

- No new dependencies. `standard` lint must pass.
- Nothing changes for users who mark no folder as production.

## Review Focus

- Group cycles in imported data: must not hang.
- Tabs opened from history lose `srcId`: matched by host, port and type.
- Held Enter after submitting a batch command: must not confirm.
- A production terminal opened while broadcasting: receives nothing.
- Accents in folder names: "produccion" finds "Producción".

## Tasks

- [x] 1. `production-guard.js`: `getProductionBookmarkIds(groups)`, `isProductionTab(tab, store)`, `getRunTargets(tabIds, store)`. Test: `production-guard.spec.js`
- [x] 2. `quick-open.js`: `searchQuickOpen({ bookmarks, bookmarkGroups, query, limit })`. Test: `quick-open.spec.js`
- [x] 3. Quick open dialog, `app_quickOpen` shortcut, local strings
- [x] 4. Folder menu, red stripe, confirm dialog, three send paths
- [x] 5. `0110.quick-open-production.spec.js` in the running app, lint, full unit suite
