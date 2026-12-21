# Eureka! design system (final, for building)

This is the source of truth for goals **G5–G8**. It collects every decision Mathuri approved on 2026-12-15. The [design log](design-log.md) has the full history, including options she turned down. **Where the log and this file disagree, this file wins.**

## Approved mockups (build from these)

| Screen | Mockup | Source page |
|---|---|---|
| TV: game board | [game-board.png](mockups/game-board.png) | [game-board.html](mockups/game-board.html) |
| TV: clue | [clue-blue-gradient.png](mockups/clue-blue-gradient.png) | [clue-blue-gradient.html](mockups/clue-blue-gradient.html) |
| TV: Double Eureka! | [double-eureka-1-gradient.png](mockups/double-eureka-1-gradient.png) | [double-eureka-1-gradient.html](mockups/double-eureka-1-gradient.html) |
| TV: join / lobby | [join-1b-pink-pill.png](mockups/join-1b-pink-pill.png) | [join-1b-pink-pill.html](mockups/join-1b-pink-pill.html) |
| TV: how to play | [how-to-play.png](mockups/how-to-play.png) | [how-to-play.html](mockups/how-to-play.html) |
| Phone: all 13 states | [phone-states.png](mockups/phone-states.png) | [phone-states.html](mockups/phone-states.html) |
| Host: My Games | [host-my-games.png](mockups/host-my-games.png) | [host-my-games.html](mockups/host-my-games.html) |
| Host: edit board | [host-edit-board.png](mockups/host-edit-board.png) | [host-edit-board.html](mockups/host-edit-board.html) |
| Host: control panel (clue, someone buzzed) | [host-control.png](mockups/host-control.png) | [host-control.html](mockups/host-control.html) |

The source pages are plain HTML and CSS, and their exact values are the spec. They embed the fonts as base64, so read the CSS rather than the whole file.

**Superseded (don't build from these):** palette-1 to palette-4, theme-lightbulb-moment, logo-draft, logo-stroke, logo-colour-compare, design-system.png/.html (early draft), game-board-a-french-blue, clue.png (flat), double-eureka.png and double-eureka-2 and -3, join-1-current-layout, join-1a-pink-text, join-2-kahoot-layout, join-floating-names (Mathuri rejected floating names).

## Colours

The seven palette colours ([palette.md](palette.md)) and their jobs:

| Token | Hex | Job |
|---|---|---|
| `regal-navy` | `#0C316D` | Page background everywhere; played board tiles; text fields; text on Bright Amber |
| `french-blue` | `#0F4191` | Outlines and dividers; quiet pills; secondary-button outline; played-tile outline |
| `cobalt-blue` | `#1048A0` | Board tiles (flat); start of the blue gradient |
| `cayenne-red` | `#F25C05` | Category headers; heading chips ("How to play", "Final Round", category on the clue) |
| `golden-orange` | `#F0A202` | Numbers: point values, scores, money, join code, countdown, rule numbers |
| `bright-amber` | `#FFD000` | Logo; selected-tile ring; "You buzzed first!"; host's private answer box; titles on the celebration gradient |
| `berry-lipstick` | `#D90368` | Primary buttons; live pills ("Buzzers open", "Players (8)", "Buzzed in"); the BUZZ button |

Neutrals outside the seven: text `#FFFFFF`, secondary text `#B8C8EA`, BUZZ button edge `#9E024C`.

**Gradients** (both 135°, top-left to bottom-right):
- **Blue card:** `cobalt-blue 0% → french-blue 50% → regal-navy 100%`, plus a 3px inset `french-blue` border. Used for the clue card, how-to-play card, name cards in the lobby, the phone score card and host panels.
- **Celebration:** `cayenne-red → berry-lipstick`, with a Bright Amber Anton SC title. Used for Double Eureka! on the TV and phone, "You won!", and the Double Eureka! badge in the editor.

**Not wanted:** an outline or stroke on the logo; floating or drifting names; French Blue category headers; gradients on board tiles (tiles stay flat Cobalt).

## Fonts

| Font | Use | File |
|---|---|---|
| Luckiest Guy | The "Eureka!" logo only | `src/app/fonts/LuckiestGuy-Regular.ttf` (Apache 2.0) |
| Anton SC | Big text: values, scores, headings, category names, clue text, button labels, pills | `src/app/fonts/AntonSC-Regular.ttf` (OFL) |
| Roboto Medium (500) | Everything else: body, labels, hints, inputs, small buttons | **Not in the repo yet.** Load it with `next/font/google` (`Roboto`, weight 500; Apache 2.0), or add the TTF with its licence. |

Load the two local fonts with `next/font/local`. Geist is replaced.

## Type sizes

| Role | TV (1920 wide) | Phone (390 wide) | Host (1440 wide) |
|---|---|---|---|
| Logo (Luckiest Guy) | 72 on the board, 96 on the lobby | 34 in the top bar, 64 on the join screens | 34 in the top bar |
| Point value / score | 72 | 48 | 22–28 |
| Heading | 48–56 | 44–56 | 52 (page title), 28 (panel) |
| Category name | 36 | 32–36 | 20–24 |
| Clue text | 88 (Anton SC) | n/a (phones never show clues) | 40 |
| Pill / button label (Anton SC) | 48 | 24 (pill), 30 (button) | 20–28 |
| Body (Roboto Medium) | 24–32 | 16–20 | 15–18 |

TV sizes in the mockups are px at 1920 × 1080. In code, scale them with the viewport, as the current components do with `vw`/`vh`.

## Shapes and parts

- **Radii:** board tiles 14px (12px in the host editor); big cards 28px on TV, 20px on phone and host; pills and buttons fully rounded.
- **Board tile states:** ready = flat Cobalt with a Golden Orange value; selected = 6px inset Bright Amber ring; played = Regal Navy with a 3px inset French Blue outline and no value.
- **Numbers** get a hard drop shadow `0 4px 0 rgba(0,0,0,.3)`.
- **Buttons:**
  - primary = Berry Lipstick pill with white Anton SC
  - secondary = transparent pill with a 2px French Blue outline and Roboto Medium
  - tertiary = plain secondary-text link (Duplicate, Delete)
  - danger = transparent pill with a 3px Berry Lipstick outline (as Incorrect)
  - disabled = 40% opacity
- **Pills:** live = Berry Lipstick with white Anton SC and a white dot; quiet = French Blue with secondary text and dot.
- **Text fields:** Regal Navy with a 2–3px French Blue inset outline; money and codes in Golden Orange Anton SC.
- **Phone BUZZ button:** 300px circle, Berry Lipstick, 12px soft pink halo, `#9E024C` bottom edge.
  - Locked = empty navy circle with a French Blue ring and "Locked".
  - Won = Bright Amber circle with navy "You buzzed first!".
  - Lost = navy circle with "Someone else got it" and the winner's name.
- **Motion:** keep the existing flip-and-zoom clue reveal and the reduced-motion fallbacks. No other new motion.

## Board editor: the side panel (approved 2026-12-15)

Mathuri approved the right-side editor panel in [host-edit-board.png](mockups/host-edit-board.png). It **replaces the popup (modal dialog)** the editor uses today.

- **Opening:** clicking a clue opens the editor panel on the right side of the screen. The board shifts left and narrows to make room, so nothing is covered.
- **Switching:** clicking another clue while the panel is open swaps the panel to that clue. The panel stays open.
- **Closing:** clicking anywhere outside the panel, or pressing Escape, closes it. The board then slides back to the centre at full width.
- **Style:** a blue-gradient card, about 380px wide. It shows the category chip, value and round at the top, then Clue, Answer, the Double Eureka! switch and the save status ("Saving…" / "Saved").
- **Category panel (G10):** clicking a category header opens the same right-side panel with the category tools (rename, AI fill, write your own). There is one panel, never two at once.
- **Narrow screens (under about 900px wide):** the panel covers the board at full width, as the popup does today. This is a default; flag it for Mathuri.
- **Accessibility:** move keyboard focus into the panel when it opens, and back to the clicked clue or header when it closes. Keep the clue's accessible name.

## Screens without a mockup (follow these defaults)

Build these from the patterns above. List each one in the task's completion notes so Mathuri can review it:

- **TV clue banner, other states:**
  - buzzers closed = quiet pill "Buzzers closed"
  - someone buzzed = live pill with "*Name* buzzed in!"
  - Double Eureka! clue = celebration-gradient pill
- **TV scoreboard:** ranked rows on a blue card; names in Anton SC, scores in Golden Orange; leader row highlighted like the buzzed-in row on the host scores.
- **TV Final Round:** Cayenne Red "Final Round" chip, the category in a blue card, the countdown in Golden Orange, and the reveal rows on blue cards.
- **TV winner:** celebration gradient with the winner's name in Bright Amber Anton SC.
- **TV lobby with ~25 players:** the name grid grows from 2 to 3 to 4 columns and the cards shrink, so 25 names fit with no scrolling.
- **Host home, sign-in, New game, game page, and the other control-panel phases** (lobby, how to play, pick a clue, Final Round, game over, rejoin requests): the host top bar, blue cards, and the button and field styles above.
- **Favicon and app icons:** an "E!" in Luckiest Guy, Bright Amber on a Regal Navy rounded square. This is a proposal; flag it for Mathuri.
- **Board editor, Round tabs:** the mockup shows Round 1 / Round 2 / Final Round as tabs (buttons that switch which round you see). Mathuri hasn't decided yet, so keep the current layout, where the rounds are stacked down one long page.
