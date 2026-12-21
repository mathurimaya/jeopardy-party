# Eureka! design inputs (what Claude needs from Mathuri)

The design goals in Stride were **blocked** until the inputs below were ready. All inputs are now **ready** (2026-12-15). Build from **[design-system.md](design-system.md)**, which lists every approved decision and mockup. Running notes and history live in [design-log.md](design-log.md).

| Stride goal | Input needed from Mathuri | Status | Where / notes |
|---|---|---|---|
| **G5: Add Mathuri's Eureka! logo, favicon and app icons** | Approved logo | ready | "Eureka!" in Luckiest Guy, flat Bright Amber `#FFD000`, no outline. Built in code from the font file; no separate SVG needed. |
| | Square mark for the favicon | ready (proposal) | Default in design-system.md ("E!" on Regal Navy). Flag it for Mathuri's review. |
| **G6: Apply the Eureka! design system** | Colour palette and roles | ready | design-system.md → Colours |
| | Fonts | ready | Luckiest Guy and Anton SC in `src/app/fonts/`; Roboto Medium via `next/font/google` |
| | Type scale and button styles | ready | design-system.md → Type sizes, Shapes and parts |
| **G7: Restyle the TV screens** | Lobby, board, clue reveal, Double Eureka!, how to play | ready | Mockups listed in design-system.md |
| | Scoreboard, Final Round, winner | ready (defaults) | No mockups: follow "Screens without a mockup" in design-system.md and flag them for review |
| | ~25 players in the lobby | ready (default) | The grid grows to 3–4 columns and the cards shrink |
| **G8: Restyle the host and phone screens** | Host: My Games, editor, control panel | ready | Mockups listed in design-system.md |
| | Host: home, sign-in, New game, game page, other control phases | ready (defaults) | Follow the host patterns; flag them for review |
| | Phone: join, buzzer, wagers, Final Round, results | ready | phone-states.png (13 states) |

## Order

Logo (G5) → design system (G6) → TV screens (G7) → host and phone screens (G8). Each one builds on the one before.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-16 | Mathuri makes the logo elsewhere; Claude only integrates it |
| 2026-12-16 | Mathuri gathers design-system requirements; the Stride goal applies them |
| 2026-12-16 | Host and phone restyling are one goal |
| 2026-12-16 | Unblocked goals run first, so Stride keeps working while the look is being defined |
| 2026-12-15 | The logo is the Luckiest Guy wordmark in Bright Amber with no outline, built in code |
| 2026-12-15 | All design inputs are ready; design-system.md is the source of truth for G5–G8 |
