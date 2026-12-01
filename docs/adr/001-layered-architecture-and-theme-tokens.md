# ADR 001: Layered architecture and the CSS-token bridge

- Status: Accepted
- Date: 2026-12-01

## Context

The app started as a working prototype: one browser module owned rendering, a
second owned app state and dialogs, and the Node CLI mixed hardware I/O,
presentation, and process lifecycle. Business values (telemetry windows,
workout tolerances, storage keys, render geometry) were repeated across
domain, web, CLI, and tests, and colour values were duplicated between CSS,
Three.js materials, canvas effects, and the PWA manifest.

The protocol/workout core was already pure and well tested. The risk was that
future changes to hardware, the renderer, or the UI would require edits in
several unrelated places, and that behavior could drift silently because the
dependencies between layers were conventional rather than enforced.

## Decision

1. **Layer the code by dependency direction.** `config` and `format` are
   leaves; `domain` builds on them; `ports` describe external capabilities;
   `services` implement policy with injected ports; `adapters` implement the
   ports; `cli`, `web/app`, `web/ui`, and `web/render` are application layers;
   `src/index.ts` and `web/src/main.ts` are composition roots.
2. **Keep the shared core platform-free.** `src/config`, `src/domain`,
   `src/format`, `src/ports`, and `src/services` may not import external
   packages, browser globals, Node built-ins, adapters, or CLI code. Node and
   browser differences live only in adapters, platforms, and composition
   roots.
3. **Put hardware behind small ports.** The CLI depends on scanner,
   connection, notification, and GATT-explorer interfaces; noble implements
   them inside `src/adapters/noble`. Web Bluetooth and the simulation source
   implement one telemetry-source contract for the dashboard.
4. **Make configuration the single source for repeated policy.** Typed
   `*.config.ts` modules own protocol UUIDs and scales, device ranking,
   telemetry/session windows, workout tolerances and scoring, storage/query
   keys, PWA identity and cache policy, and renderer geometry/timing. One-off
   literals and test fixtures stay local.
5. **Treat CSS custom properties as the canonical design tokens.**
   `web/src/styles/tokens.css` defines primitives plus semantic light/dark
   tokens. CSS consumes them directly. JavaScript reads them through
   `web/src/theme/bridge.ts` and passes a typed snapshot into the Three.js
   engine and canvas effects; renderers do not hardcode colours or query app
   DOM. The build reuses the same tokens for `theme-color` and the PWA
   manifest.
6. **Generate PWA metadata from config and the bundle.** A Vite plugin
   generates `manifest.json` and `sw.js` from `pwa.config.ts`, the token file,
   and the emitted assets. The cache name hashes the bundle, the precache list
   includes hashed assets and install icons, and dev serves the manifest from
   memory.
7. **Enforce the boundaries with tests.** `src/architecture.test.ts` checks
   layer imports, platform globals, adapter/noble confinement, and key
   ownership. `src/theme-contract.test.ts` checks token coverage, token
   duplication, and color literals.

## Consequences

- The domain, formatters, and services are testable in Node without DOM,
  noble, Three.js, or a bike.
- The CLI and dashboard can evolve their hardware and rendering adapters
  independently; the simulation source and BLE source are interchangeable.
- Visual changes must go through tokens or renderer config, which keeps DOM,
  Canvas, and Three.js colours aligned.
- The composition roots are larger than the rest of their layers, but they
  only wire dependencies and lifecycle.
- The theme bridge snapshots tokens when the renderer is constructed. Live
  retinting of an existing scene on theme change would need a subscription
  path; the current behaviour matches the pre-refactor app.
- The build has one small Vite plugin and a set of pure generator modules,
  but still no runtime dependency or UI framework.

## Alternatives considered

- **A framework or state library.** Rejected: the app is small, strict
  TypeScript and a minimal store already cover it, and the refactor was meant
  to clarify boundaries rather than introduce runtime dependencies.
- **A dependency-injection container or global event bus.** Rejected:
  explicit constructor parameters and small ports map to the current concerns
  without hidden wiring.
- **Per-renderer palettes or CSS-in-JS.** Rejected: they recreate the
  duplication this refactor removes and make CSS/Canvas/Three drift again.
- **Generating config at runtime from CSS.** Rejected: config is needed by
  pure/domain code that cannot touch the DOM; build-time extraction keeps CSS
  canonical for colours without giving domain code browser dependencies.
