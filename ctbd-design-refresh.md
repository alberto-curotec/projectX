# CTBD look & feel refresh — direction

Status: **shipped as v2.0.0** (2026-12-04; briefly packaged as 1.31.0, never deployed under that number).
Canvas: https://claude.ai/artifact/K57uv9ygBBiUUUwcvSYjpL

## Decisions (AR, 2026-12-04)
- **Built on the org's Curotec Design System** (https://claude.ai/artifact/Tyn8qHxYJ4NHxxhMr6QHu6): navy #222C47 ink, electric blue #3A66FF primary, cyan #1FD3DA accent, gold #F4B13A sparing (PTO), slate ramp, Plus Jakarta Sans, radii 8/12/16, navy-tinted shadows.
- **Direction: "A layout + B blocks".**
  - **A's calm, planner-style layout:** flat header, KPI row of big numbers without boxes, thin dividers.
  - **B's solid blocks:** solid blue billable calendar blocks, slate non-billable, striped gold PTO.
- **Theme:** dark/light switch in the header. The default follows the computer's setting; the switch overrides it and is remembered per person, keyed by email (the web app runs as the deployer, so UserProperties is shared).
- Retagged as a **major version (2.0.0)** because of the size of the visual change; nothing technical breaks.
- Weekly hours bar on developer cards: left out (would need extra ClickUp calls).

## How it's built (v2.0.0)
- Theme tokens in `:root` (light) and `[data-theme="dark"]`. Every stylesheet colour goes through them; test131 fails on a hard-coded colour.
- An early head script sets `data-theme` before paint, from the browser cache or else the computer's setting. The server value (`getViewerContext().themePref`) wins once it loads.
- Server: `getThemePref()` / `setThemePref(theme)` in ScriptProperties under `theme:<email>`.
- An appearance section at the end of the stylesheet overrides the older rules.
- Day panel cards carry `is-bill` / `is-nonbill` for the stripe (saved state).

## Open ideas
- An "Auto" option to go back to following the computer after choosing a theme.
- Mock and polish the importer modal, settings, New entry card and save bar further if needed.
