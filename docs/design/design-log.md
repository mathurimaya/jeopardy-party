# Eureka! design log

A running log of screenshots and thoughts on the look and feel. Newest entries at the bottom.

Screens: **TV** (shared display) · **Host** (control screen) · **Phone** (player buzzer)

---

## 2026-12-15: Reference images

### Kahoot lobby (inspiration)

![Kahoot lobby](screenshots/2026-12-15-ref-kahoot-lobby.png)

- **Screen:** TV (lobby / join screen)
- **Source:** Kahoot! (external reference)
- **Notes:** Saved for reference.

### Jeopardy board (inspiration)

![Jeopardy board](screenshots/2026-12-15-ref-jeopardy-board.png)

- **Screen:** TV (game board)
- **Source:** Jeopardy!-style board (external reference)
- **Notes:** Saved for reference.

---

## 2026-12-15: Logo direction

![Luckiest Guy sample](screenshots/2026-12-15-logo-font-luckiest-guy.png) ![Yellow reference](screenshots/2026-12-15-ref-yellow.png)

- **Screen:** Logo (all screens)
- **Mathuri's notes:**
  - Logo font: **Luckiest Guy** (Google Fonts), for the logo only. Make sure the font file is in the repo.
  - Colour: **yellow**, like the yellow reference. Mock it up on the **Kahoot blue**.
  - Style: a super-thick stroke with a thin gap inside, like the CNN logo. Like the thinnest line with the biggest stroke weight.
- **Sampled colours:**
  - Kahoot blue `#1048A0` (lighter curve `#114FB2`)
  - Yellow face `#F1DF03` → `#FFFF00` (mid `#FAEE04`)
  - Brown 3D edge `#833B0B`
- **Licence:** Luckiest Guy is Apache 2.0 (free to use and ship).
- **Draft 1** (superseded): four stroke variants with a gradient and a 3D edge.

### Update: CNN reference

![CNN logo reference](screenshots/2026-12-15-ref-cnn-logo.png)

- **Mathuri's notes:**
  - Disregard the stroke description and follow the CNN logo instead: fat letters with a thin line running through them.
  - Flat **#FFFF00** yellow for now. No gradient and no brown edge.
  - Mathuri will add a shadow effect herself.
- **Draft 2** (dropped): the CNN-style inside line didn't work.

### Update: plain logo

- **Mathuri's notes:** Forget the inside line. Show one draft at a time, without variations.
- **Font:** Mathuri downloaded Luckiest Guy. It's now in `src/app/fonts/` (`LuckiestGuy-Regular.ttf` plus `LuckiestGuy-LICENSE.txt`).
- **Draft 3:** [mockups/logo-draft.png](mockups/logo-draft.png) ([source page](mockups/logo-stroke.html)): "Eureka!" in Luckiest Guy, #FFFF00 on #1048A0. Mathuri will add a shadow.

---

## 2026-12-15: Colour theme draft ("Lightbulb Moment")

![Theme draft](mockups/theme-lightbulb-moment.png)

- **Ask:** Use /theme-factory to come up with colours from the references: similar to real Jeopardy, but slightly different and fun.
- **Jeopardy board sampled:** blue `#00309E`, gold values `#E6AA5C`, black gridlines.
- **Draft palette:**

| Name | Hex | Use |
|---|---|---|
| Night Sky | `#0A2463` | Page background, gridlines (navy, not black) |
| Eureka Blue | `#1048A0` | Board tiles, main surfaces |
| Spark Blue | `#2E6FE0` | Category headers, hover, selected |
| Eureka Yellow | `#FFFF00` | Logo only |
| Bulb Gold | `#FFC83D` | Point values, highlights |
| Buzzer Pink | `#FF4F8B` | Buzzer, big moments, the bonus clue |
| Correct Mint | `#2EE6A6` | Correct answers, score up |
| Chalk | `#FFFFFF` | Text, categories |

- **Status:** waiting on Mathuri's feedback. Fonts on the board are placeholders (only the logo font is decided).
- [Source page](mockups/theme-lightbulb-moment.html)

---

## 2026-12-15: Brand and design system: fonts, shape, palettes

- **Mathuri's notes:**
  - Focus: brand and design system, using the **main clue board** (TV) as the reference screen.
  - **Anton SC**: numbers, category headers and other big main text. Clues may use it too (decided screen by screen later).
  - **Roboto Medium**: the third font in the hierarchy, for additional text.
  - **Shape:** tall like Jeopardy's clue cards, but with slightly rounded corners instead of sharp edges.
  - **Pills/buttons:** not sure yet; leave as is.
  - Wants several palettes to choose from, one with pink, orange and blue.
- **Font hierarchy:** Luckiest Guy (logo only) → Anton SC (big main text) → Roboto Medium (additional text).
- **Fonts in repo:** `src/app/fonts/AntonSC-Regular.ttf` + `AntonSC-OFL.txt`. Roboto Medium isn't in the repo yet (the mockups used the copy installed on this computer).
- **Board mockups** (14px corner radius, no pills):
  - [Lightbulb Moment](mockups/palette-1-lightbulb.png): blue board, gold numbers. Closest to Jeopardy.
  - [Sunset Arcade](mockups/palette-2-sunset-arcade.png): electric blue board, hot pink headers, tangerine numbers.
  - [Neon Night](mockups/palette-3-neon-night.png): violet board, teal headers, yellow-gold numbers.
- **Decision:** version 1, the **orange-to-pink gradient with the Bright Amber title**, is her favourite. Gradients are now part of the look (Cayenne Red → Berry Lipstick, 135°).

---

## 2026-12-15: Merged palette ("Lightbulb Arcade")

![Lightbulb Arcade](mockups/palette-4-lightbulb-arcade.png)

- **Mathuri's notes:** Merge Lightbulb and Sunset. Orange headers, Lightbulb's blue and gold numbers, Sunset's orange, a hotter pink and a purple accent. Make the logo yellow warmer and give it a black outline so it stands out.
- **Palette:**

| Name | Hex | Use in the draft |
|---|---|---|
| Night Sky | `#0A2463` | Background |
| Eureka Blue | `#1048A0` | Board tiles (used tiles `#0D3A85`) |
| Blaze Orange | `#F25C05` | Category headers, white text (was Tangerine `#FFA62B` with navy text) |
| Bulb Gold | `#FFC83D` | Point values |
| Eureka Yellow | `#FFD60A` | Logo (warmer than `#FFFF00`), black outline `#000000` |
| Hot Pink | `#FF1F7A` | Selected tile outline |
| Grape | `#8B3DFF` | Accent, not placed yet |
| Chalk / secondary | `#FFFFFF` / `#A9C1EE` | Text |

- **Status:** waiting on Mathuri's feedback.

### Update: palette trimmed and renamed

- **Mathuri's changes:** Night Sky → **Imperial Blue**; used tile → **Regal Navy**; Blaze Orange → **Cayenne Red**; Bulb Gold → **Golden Orange `#F0A202`**. Removed Hot Pink, Grape, Black, White and Soft Blue from the palette.

| Name | Hex | RGB |
|---|---|---|
| Imperial Blue | `#0A2463` | 10, 36, 99 |
| Cobalt Blue | `#1048A0` | 16, 72, 160 |
| Regal Navy | `#0D3A85` | 13, 58, 133 |
| Cayenne Red | `#F25C05` | 242, 92, 5 |
| Golden Orange | `#F0A202` | 240, 162, 2 |
| Eureka Yellow | `#FFD000` | 255, 208, 0 |
| Berry Lipstick | `#D90368` | 217, 3, 104 |

- **Renamed:** Eureka Blue → Cobalt Blue.
- **Changed:** Eureka Yellow `#FFD60A` → `#FFD000`.
- **Added:** Berry Lipstick `#D90368` (not placed on the board yet).
- In the mockup, the selected-tile outline is now Eureka Yellow (Hot Pink was removed). The mockup still uses white text and the black logo outline.

---

## 2026-12-15: Final palette saved

- Mathuri refined the palette in an outside generator and sent the final seven colours. Saved as [palette.md](palette.md) (text) and [palette.png](palette.png) (image).
- **Changes from the draft:** Imperial Blue dropped; Regal Navy is now `#0C316D`; new **French Blue** `#0F4191`; Eureka Yellow renamed **Bright Amber** `#FFD000`.
- **Next:** Mathuri will assign which colour goes where.

---

## 2026-12-15: Design system draft 1

![Design system draft 1](mockups/design-system.png)

- **Ask:** Build out the design system, with the main clue board as the reference screen.
- [Source page](mockups/design-system.html) (fonts embedded: Luckiest Guy, Anton SC, Roboto Medium)
- **Colour roles** (board roles carried over from Lightbulb Arcade; ones marked *proposed* are new):

| Colour | Hex | Role |
|---|---|---|
| Regal Navy | `#0C316D` | Page background (*proposed*, replaces Imperial Blue) |
| Cobalt Blue | `#1048A0` | Board tiles, main surfaces |
| French Blue | `#0F4191` | Played-tile outline, panels, dividers (*proposed*) |
| Cayenne Red | `#F25C05` | Category headers |
| Golden Orange | `#F0A202` | Point values, scores |
| Bright Amber | `#FFD000` | Logo, selected tile |
| Berry Lipstick | `#D90368` | Buzz-ins, bonus clue (*proposed*) |

- **Type scale (TV):** Logo, Luckiest Guy 96 (72 on the board) · Point value, Anton SC 72 · Heading, Anton SC 48 · Category, Anton SC 32 · Body, Roboto Medium 24 · Small, Roboto Medium 18.
- **Cards:** tall, 14px corners, 10px gaps. States: category, ready, selected (6px Bright Amber ring), played (empty Regal Navy slot with a 3px French Blue outline; French Blue on its own was too close to Cobalt to read).
- **Still open:** buttons and pills; clue-text font; host and phone sizes; white text sits outside the seven colours.

### Update: no logo outline, flow-by-flow order

- **Mathuri's notes:** Remove the black outline from the logo (she hates it). The logo is now flat Bright Amber with no outline.
- **Order from here:** design flow by flow: 1) Game board (TV), 2) Join QR code screen (TV), 3) Player screen (phone), 4) Host screen.
- **Status:** waiting on Mathuri's feedback.

---

## 2026-12-15: Game board screen (TV), draft 1

![Game board draft 1](mockups/game-board.png)

- **Screen:** TV, flow 1 of 4 (game board)
- Built from design system draft 1 at full TV size (1920 × 1080): the board fills the screen below the logo and round title.
- Category names up to 36 (from 32), 12px gaps (from 10). Logo flat Bright Amber, no outline.
- [Source page](mockups/game-board.html)
- **Status:** Mathuri is giving notes (below).

### Update: logo colour kept, notes round 1

- **Logo colour:** compared Golden Orange and Bright Amber on the board ([comparison](mockups/logo-colour-compare.png)). Mathuri kept **Bright Amber `#FFD000`**.
- **Note 1a:** French Blue category headers instead of Cayenne Red: [mockup](mockups/game-board-a-french-blue.png) ([source page](mockups/game-board-a-french-blue.html)). French Blue and Cobalt Blue are close, so the header row blends into the tiles.
- **Decision:** Mathuri loves the orange headers. French Blue headers are scratched; categories stay **Cayenne Red**.

### Clue and Double Eureka! screens, draft 1

![Clue draft 1](mockups/clue.png) ![Double Eureka! draft 1](mockups/double-eureka.png)

- **Clue** ([source page](mockups/clue.html)): the clue as a big Cobalt Blue card (28px corners) over the Regal Navy background, as if the tile grew to fill the TV. The category sits in a Cayenne Red header chip at the top, with the value in Golden Orange. The clue text is white Anton SC 88. The banner shows "Buzzers open" in a Bright Amber pill with Regal Navy text.
- **Double Eureka!** ([source page](mockups/double-eureka.html)): a Berry Lipstick card with "Double Eureka!" in Bright Amber Anton SC 200 and "Waiting for the wager" in white Roboto Medium.
- **Not shown yet:** the other banner states (buzzers closed, "Name buzzed in!").
- **Status:** Mathuri is giving notes (below).

### Update: pink buzzer banner, three Double Eureka! versions

- **Buzzers open** is now **Berry Lipstick** with white text and a white dot ([clue mockup](mockups/clue.png), updated).
- **Double Eureka!** Mathuri asked to see three versions:
  1. [Orange-to-pink gradient](mockups/double-eureka-1-gradient.png): Cayenne Red top-left to Berry Lipstick bottom-right, Bright Amber title. If she likes the gradient, it can carry into other places.
  2. [Darker pink](mockups/double-eureka-2-darker-pink.png): `#9E024C`, a darker Berry Lipstick (not one of the seven colours yet), Bright Amber title.
  3. [Berry Lipstick, white text](mockups/double-eureka-3-white-text.png): Berry Lipstick with a white title.
- **Decision:** version 1, the **orange-to-pink gradient with the Bright Amber title**, is her favourite. Gradients are now part of the look (Cayenne Red → Berry Lipstick, 135°).

### Clue: flat vs blue gradient

- [Current, flat Cobalt Blue](mockups/clue.png)
- [Blue gradient](mockups/clue-blue-gradient.png) ([source page](mockups/clue-blue-gradient.html)): Cobalt Blue top-left → French Blue → Regal Navy bottom-right, 135° like the Double Eureka! gradient, with a 3px French Blue edge so the dark corner doesn't melt into the background. Subtle, because the three blues are close.
- **Decision:** **blue gradient** for the clue card.

---

## 2026-12-15: Join QR code screen (TV), draft 1

![Kahoot lobby reference 2](screenshots/2026-12-15-ref-kahoot-lobby.png)

- **Screen:** TV, flow 2 of 4 (join / lobby)
- **Ask:** two layouts with the Eureka! branding applied, carrying over the board decisions (blue gradient cards, pink pill banner, Golden Orange numbers, Bright Amber logo).
  1. [Current layout](mockups/join-1-current-layout.png) ([source page](mockups/join-1-current-layout.html)): logo on top; QR code, link and code on the left; "Players (8)" with a two-column grid of name cards on the right.
  2. [Kahoot-style layout](mockups/join-2-kahoot-layout.png) ([source page](mockups/join-2-kahoot-layout.html)): a join panel across the top (how to join, game code, QR code), a player-count pill top-left, the logo in the middle, name cards centred and wrapping, and a pink "Waiting for players" pill.
- The join code is Golden Orange Anton SC, like the point values. Name cards use the blue clue gradient. The QR code points at a placeholder address (`eureka.example`).
- Kahoot's lock and Start buttons are left off: in Eureka! the host starts the game from the host screen.
- **Decision:** layout **option 1** (current layout). Mathuri is giving detail notes (below).

### Update: "Players (8)" in pink

- **Note 1:** make "Players (8)" pink, as text or as a pill like option 2's. Both mocked up:
  - [Pink text](mockups/join-1a-pink-text.png): Berry Lipstick Anton SC. Hard to read from across a room: Berry Lipstick on Regal Navy is low contrast (about 2.3:1).
  - [Pink pill](mockups/join-1b-pink-pill.png): white text on a Berry Lipstick pill, matching the "Buzzers open" banner.
- **Decision:** **pink pill**. Pink labels on the TV are pills with white text.

### Update: floating names

- **Ask:** can the names float randomly?
- [Floating names, 8 players](mockups/join-floating-names.png) · [25 players](mockups/join-floating-names-25.png) · [live page](mockups/join-floating-names.html) (open it in a browser to see the motion)
- Names are scattered in loose rows across the players area and each drifts slowly on its own path (5–9 seconds). The drift stays small so names never bump into each other.
- Cards shrink as more people join (40 → 34 → 28), so 25 players still fit without overlapping.
- The motion stops for anyone whose device is set to reduce motion.
- **Decision:** Mathuri hates the floating names. Keep the **option 1 grid of name cards** ([join-1b-pink-pill.png](mockups/join-1b-pink-pill.png)).

---

## 2026-12-15: How to play screen (TV), draft 1

![How to play draft 1](mockups/how-to-play.png)

- **Screen:** TV, between the join screen and the first board.
- **Ask:** the current text is huge and fills the whole screen; contain it.
- **Draft** ([source page](mockups/how-to-play.html)): the logo at the top, then the six rules inside one blue-gradient card (1240px wide, 28px corners, like the clue card). "How to play" sits on the card's top edge in a Cayenne Red chip, like a category header. Rule numbers are Golden Orange Anton SC in small navy circles; rule text is white Roboto Medium 32.
- Rule wording is unchanged from the app.
- **Decision:** Mathuri loves it.

---

## 2026-12-15: Player phone screen, draft 1

![Phone buzzer draft 1](mockups/phone-buzzer.png)

- **Screen:** Phone, flow 3 of 4 (participant). Shown at iPhone size (390 × 844).
- **State shown:** in a round, buzzers open.
- **Draft** ([source page](mockups/phone-buzzer.html)): small Bright Amber logo and the player's name (Anton SC) across the top; a blue-gradient score card with the score in Golden Orange and the place ("2nd of 8"); the pink "Buzzers open" pill from the TV; a big round Berry Lipstick BUZZ button (300px, Anton SC 96, soft pink halo, darker pink edge so it looks pressable); "Read the clue on the TV" at the bottom.
- **Not shown yet:** locked, "You buzzed first!", "Someone else got it", join, waiting, wagers, Final Round and results.
- **Decision:** Mathuri loves it ("looks awesome").

### All phone states, draft 1

![Phone states draft 1](mockups/phone-states.png)

- [Source page](mockups/phone-states.html). 13 states at iPhone size, in game order: join (game code), join (your name), waiting room, how to play, buzzers closed, buzzers open, you buzzed first, someone else got it, Double Eureka! wager, Final Round wager, Final Round answer, Final Round sitting out, results.
- **Patterns carried over:** the top bar (logo and name), the blue-gradient score card, pink pills for live moments, French Blue pills for quiet ones, Cayenne Red chips for headings (How to play, Final Round), the orange-to-pink gradient for Double Eureka! and the win.
- **New, proposed:**
  - Buttons: Berry Lipstick pills with white Anton SC (Next, Join, Lock in wager, Send answer). The secondary button (Random fun name) is a French Blue outline.
  - Text fields: Regal Navy with a French Blue outline; money and the game code in Golden Orange Anton SC.
  - Buzzer states: locked is an empty navy circle; "You buzzed first!" is a Bright Amber circle; "Someone else got it" shows the winner's name in a navy circle.
  - Final Round answer: a big Golden Orange countdown.
- Wording comes from the app, except a few short hints ("Your name is on the TV", "Say your answer out loud", "You're up").
- **Decision:** Mathuri loves it ("this looks amazing").

---

## 2026-12-15: Host screens, draft 1

- **Screen:** Host, flow 4 of 4. Shown at laptop size (1440 × 900).
- **Shared:** a slim top bar with the small Bright Amber logo, where you are, and the account or session controls on the right. Main actions are Berry Lipstick pills; quieter ones are French Blue outline pills or plain text. Panels use the blue-gradient card.
- [My Games](mockups/host-my-games.png) ([source page](mockups/host-my-games.html)): a big "My Games" title with a pink "+ New game" button. Each game is a blue-gradient card: name in Anton SC, date in Golden Orange, format ("2 rounds + Final Round"), then Launch (pink), Edit board (outline), Duplicate and Delete (text).
- [Edit board](mockups/host-edit-board.png) ([source page](mockups/host-edit-board.html)): Round 1 / Round 2 / Final Round tabs, then the board as on the TV (orange category headers with a "Suggest new" AI button, blue clue cells showing the value and a preview of the clue). Empty cells are navy outlines; the Double Eureka! clue has a small orange-to-pink badge; the selected cell has the Bright Amber ring. The clue panel on the right edits the clue, answer and Double Eureka! switch, and says "Saved".
- [Control panel during a clue](mockups/host-control.png) ([source page](mockups/host-control.html)): the clue card on the left (category chip, value, clue text, the answer in a Bright Amber box marked "only you can see this", who buzzed in, big Correct / Incorrect buttons, Skip clue). Scores on the right, ranked, with the player who buzzed highlighted in pink and a score adjuster underneath. The join code sits in the top bar next to End session.
- Sample account and data are placeholders (`host@example.com`).
- **Decision:** Mathuri approved the host screens ("this is all looking great").

---

## 2026-12-15: Wrap-up

- Every approved decision is collected in [design-system.md](design-system.md), the source of truth for Stride goals G5–G8. [design-inputs.md](design-inputs.md) now marks every input ready.
- Screens without a mockup (TV scoreboard, Final Round and winner; host home, sign-in, New game, game page and the other control phases; the favicon) follow the defaults in design-system.md and are flagged for Mathuri's review.

---

## 2026-12-15: Current-state screenshots and before/after

- **Current app** ([screenshots/current/](screenshots/current/)): board, clue, lobby, how to play (TV); buzzer (phone); control panel (host). Rendered from the app's own components and Tailwind CSS with sample data, without touching the database.
- **Shareable before/after:** [share/eureka-before-after.png](share/eureka-before-after.png) (2400 × 5203). The "after" side uses the approved mockups.
