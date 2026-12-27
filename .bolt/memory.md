# Project memory

## Product intent & audience

- Interactive 3D web app (Vite + React) featuring a 3D character stage with a character named "ORION".
- Includes character info panel describing rig details (skeleton bones, facial shapes).

## Brand personality & voice

- Not yet inferred beyond polished, character-focused presentation.

## Visual design & UX direction

- 3D character rendered on a stage as the primary visual focus; supporting info panel for character details.
- Character model uses morph-based facial shapes (accessed via three.js `morphAttributes`, not `morphTargets`).

## Decisions, constraints & rationale

- Character module exports `MAIN_CHARACTER_URL`; the stage must import that name (a stale `CHARACTER_URL` import once crashed the whole app with a blank page).
- `describeCharacterClips` requires a `rig` argument; rig details (bones, facial shapes) are read directly from the loaded model rather than hardcoded.
- Fix priorities: resolve import mismatches early since a single import error can blank the entire preview.

## Open questions & assumptions

- Assumed the ORION model loads from a local character settings module; asset pipeline beyond that is unknown.
- No explicit brand or accessibility direction provided yet.