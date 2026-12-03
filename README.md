# personal-web: The Control Plane

Personal site for Venkatarao Gali, Senior Cloud Architect. The visitor stands in a
glass-walled architect's studio at night above Hyderabad; objects in the room are the
content (monitor = About, server rack blades = work history, holo-table = multi-cloud
DR, agent orb = Troubleshooting Agent, wall frames = certifications, shelf = skills,
tablet = contact, window = night skyline).

A static, accessible HTML version of the same content is pre-rendered into
`<main id="static">` at build time.

- `/?room=1` forces the 3D room, `/?room=0` forces the static page.
- Otherwise: 3D if WebGL2 is available and `prefers-reduced-data` is not set.
- `<html data-mode="room|static">` reflects the chosen mode. three.js is only
  loaded in room mode.

Stack: Vite, TypeScript (strict), three.js, Vitest, Playwright.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc --noEmit` then `vite build` to `dist/` |
| `npm run preview` | Serve `dist/` |
| `npm test` | Vitest unit tests (content rules, contract) |
| `npm run e2e` | Playwright smoke test against `vite preview` (headless Chromium, SwiftShader WebGL). Set `E2E_PORT` to change the port (default 4173). |

First run of e2e on a new machine: `npx playwright install --with-deps chromium`.

## Module ownership

| Area | Files | Entry point |
| --- | --- | --- |
| Shared contract (frozen) | `src/contract.ts` | interfaces, anchors, room coordinates |
| Content (single source of truth) | `src/content/**` | `profile` |
| Scaffold | `src/main.ts`, `src/styles.css`, `vite.config.ts`, configs, `tests/unit/content.test.ts` | |
| T1 room | `src/room/**` | `createRoom(q): RoomModule` |
| T2 exhibits | `src/exhibits/**` | `createExhibits(anchors, profile, q): ExhibitsModule` |
| T3 interaction and UI | `src/experience/**`, `src/ui/**` | `createExperience(opts): Experience` |
| T4 static page | `src/static/**` (incl. `prerender-plugin.ts`), `index.html` body content | `renderStaticHtml(profile): string` |

Content rules (enforced by tests): no phone number, email is never rendered
(`public: false`), AWS certifications are lapsed, the Troubleshooting Agent was
designed (not built), Azure means Azure OpenAI only, no headcount claims, no em dashes.
