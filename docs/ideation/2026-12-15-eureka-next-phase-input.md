# Eureka! next phase: brain dump for ideation

*Date: 2026-12-15*
*Purpose: input for `/stride-ideation:ideate --input` (read-only seed, not the requirements doc itself)*
*Sources: `docs/ideation/2026-12-12T172245-eureka-mvp-requirements.md` (MVP doc), `docs/requirements.md` (detail doc), Stride completion notes, and Mathuri's findings from the Dec 15 rehearsal.*

---

## 1. Where things stand (Dec 15, 2026)

**Built and live at eureka.mathurimaya.com** (Stride goals G1–G4, all complete):
- Invite-only host accounts with magic-link sign-in; My Games with create, duplicate and delete
- Starter clue bank (30 categories × 5 clues, 6 Final Round clues) and a Christmas pack, auto-filled at random into new games
- Launch with join code and QR; three synced views: TV display, host control panel, player phone
- Buzzers (server-decided first buzz, auto-open about 1 second after a clue is picked), Correct/Incorrect, score adjustment, Double Eureka! wagers, Final Round (wagers, 60-second typed answers, synthesised countdown music, host-ordered reveal), winner screen
- Late join; rejoin on the same phone automatically, or a new phone with host confirmation
- Board editor with auto-save: category names, clues, answers, Final Round, Double Eureka! cell choice (1 in Round 1, 2 in Round 2)
- AI suggestions: alternatives for one clue, and a replacement category

**Rehearsal results (Dec 15, Mathuri):** editing and saving work; AI clue and category suggestions work; Double Eureka! editing works; buzzers work. Final Round not yet tested live.

**Dates still ahead:**
- Dec 16, 2026: work-team test (clue modifications)
- Dec 26, 2026: sister hosts her own customized game on her own account
- Dec 28, 2026: party, full game with no restarts

**Constraints carried over from the MVP doc (unchanged):**
- Browser only; players never make accounts
- Host sign-up stays invite-only for the MVP
- The host screen must stay separate from the TV display; the TV never shows answers
- Original IP only: our own name, logo, look and music. No trademarks, logos, fonts, theme music or **clue text** from the TV show
- Stack: Next.js on Vercel Hobby, Supabase free tier, Claude API server-side only
- Designed for 1–10 players; 1 player must work fully

---

## 2. Findings and requests from Dec 15

### Quick fixes
- **Edit board button** on My Games is styled differently from the other buttons. Align it.
- **New game lands in the board editor.** After creating a game, go straight to the editor instead of a separate page.
- **Live status on My Games.** Show when a game is live or started. A live game can't be edited; for now the host must end the game (and reset) to edit it. Show a clear message saying so.

### Board editor
- **Undo and Redo.** Buttons at the top right, plus Ctrl+Z to undo and Ctrl+Y / Ctrl+Shift+Z to redo the last change.
- **Category panel (one panel per column, not per cell).** Clicking a category column opens a pop-out panel like the clue one. In it the host can:
  - rename the category;
  - type a category idea and have AI fill the column's 5 clues, with a warning: "This will reset the clues in this category and you'll lose your changes";
  - write a fully custom category and custom clues by hand.
  - This replaces today's inline rename and "Suggest replacement category with AI".
  - Saving the column should be all-or-nothing (today a replacement saves the title and each clue separately, so a failure midway can leave a mix of old and new).
- **Theme board generator.** The host types a theme and regenerates the whole board. The Christmas / mixed choice moves out of the New game page and into this generator. (The MVP doc's "theme box" in goal 5.)

### Clue bank 2.0
- **More and better clues.** The original 30 categories are fine; add more, and more creative ones.
- **Wordplay category formats** (formats are fine to borrow; every clue is written fresh, never copied from J-Archive or the show), for example:
  - Ends with Y (every answer ends in Y)
  - Before & After
  - Rhyme Time
  - Starts with a given letter
  - Hidden words
  - Same first letter, or answers containing the category name
- **Difficulty levels** (easy, medium, hard) for auto-generated and theme-generated boards. Moved up from post-MVP.
- Mathuri reviews new categories before they go into the bank, as with the original bank.

### Media clues (MVP goal 5, Dec 26)
- **Image clues:** the host uploads a photo to a clue in the editor; it shows on the TV during the reveal. The bank itself stays text-only.
- **Video clues:** upload with size and length limits (proposed about 100 MB and 2 minutes; MP4/MOV/WebM). Open question from the MVP doc: exact limits and how many fit in about 1 GB of free storage.
- **Video on the TV,** playing with sound, with play / pause / replay from the host control panel.

### Party polish (MVP goal 6, Dec 28)
- Fixes from the Dec 16 test (unknown until then)
- **Keep phones awake** so players don't miss the buzzer opening (a blind spot named in the MVP doc, not built yet)
- **Final Round music from a YouTube video** Mathuri will supply, starting at about the same moment the buzzers would open. Open question: the track's licence. The original-IP constraint asks for original or royalty-free music; this is Mathuri's call.
- Original sound effects: buzz, correct, incorrect, winner (countdown music is already done)
- How-to-play polish

### Eureka! look and identity (new goal, split out of goal 6)
- Our own logo (none exists yet)
- Colours, fonts and the board and clue-reveal look, in the spirit of §2 of the detail doc: deep blue board, gold values, bold uppercase type, dramatic flip-and-zoom
- Consistent styling across the TV, host and phone screens, including buttons

### Reliability and housekeeping
- Set up a separate test database and run the full-game automated test (written, never run, because the only database is production)
- Close the test gaps and minor bugs that reviews logged but skipped
- Auto-delete player names and scores after a set period (proposed 30 days; promised in the detail doc's privacy section, not built)

---

## 3. Later backlog (after the Dec 28 party)
- **Edit a game while it's live,** mid-way through
- **Saved personal categories and clues** per host account, reusable across games

## 4. Post-MVP (from the detail doc, roughly in its order)
1. Free vs. paid plans (Stripe; plan limits; terms and privacy policy; move off Vercel Hobby before charging)
2. Clue text on players' phones, for accessibility
3. A host setting to let $0-or-below players into the Final Round
4. Sharing games between hosts, or co-hosting
5. 3+ rounds, and custom board sizes or values
6. Custom themes and colours per game
7. Player profiles: remembering players across games, with history and stats

(Difficulty levels moved up into Clue bank 2.0.)

---

## 5. Things only Mathuri can do
- Run the Final Round live (one phone as the only player works; a private browser window can be a second player)
- Run the Dec 16 test and note what goes wrong
- Review new clue bank categories
- Supply the YouTube link for the Final Round music and decide on its licence
- Dry-run her sister's flow before Dec 26: add her email to the approved list, she signs in, creates, edits and hosts
- Work through the manual checks handed back on past Stride tasks (real phones, TV, rejoin, a second host account)
- Approve commits, pushes and any database migration

---

## 6. Questions for the ideation session
- What must be done for Dec 26 versus Dec 28, and what can wait until after the party?
- Is the theme board generator or the category panel more important for Dec 26?
- Is video worth the risk before Dec 28, or should image clues ship alone?
- How many new clue bank categories, and how many wordplay ones?
- How should difficulty be set: per game, per round, or per category?
- Does the look and identity goal need to land before the party, or just the logo?
- What does "end the game and reset" mean for a live game: end the session only, or also clear played clues and scores?
