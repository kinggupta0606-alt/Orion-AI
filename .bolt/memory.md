# Project memory

## Product intent & audience

- Vite + React desktop-style OS simulation app with a 3D character "ORION" on a stage; multiple tabs/modules: Dashboard, AI Conversation, Computer Controls, Gaming Mode, Activity History, subpage modules, and window controls (minimize/restore, close/shutdown/restart).
- Audience expects a playful, polished "AI desktop companion" experience where every visible control does something real.

## Brand personality & voice

- Enthusiastic, casual, character-focused; polished with visible feedback (toasts, confirm dialogs) for every user action.

## Visual design & UX direction

- **Animated blue background** (explicit request): slowly rotating blue aurora glow plus floating wandering blue light orbs; aesthetic and dynamic; respects `prefers-reduced-motion`.
- Full-screen window-control pattern: minimize → "running in background" screen with restore; close → confirm dialog → shutdown screen with restart button.
- Interaction pattern: every button triggers real behavior plus a toast confirmation; destructive/navigation actions get confirm dialogs (e.g., Exit ORION, close).
- Modals used for help and profile; Quick Actions jump to matching modules; activity cards and subpages (Configure / Open controls / Gaming Mode) navigate and give feedback.
- Speaker button toggles mute/unmute of voice replies.

## Decisions, constraints & rationale

- Character module exports `MAIN_CHARACTER_URL`; the stage must import that exact name (a stale `CHARACTER_URL` import once blanked the whole app). Resolve import mismatches early.
- `describeCharacterClips` requires a `rig` argument; rig details (bones, facial shapes) are read from the loaded model, not hardcoded. Facial shapes use three.js `morphAttributes`, not `morphTargets`.
- Wiring strategy: sweep every tab for dead buttons, group edits by component type (dashboard props, window controls, quick actions, activity cards, help/profile), then apply styles last (background, toasts, modals, minimized/shutdown screens).

## Open questions & assumptions

- **AI Conversation replies are canned local responses** — no real AI backend yet; user may want a real integration next.
- ORION model assumed to load from a local character settings module; broader asset pipeline unknown.
- Accessibility beyond reduced-motion and no explicit brand tokens (fonts, exact palette) not yet defined.