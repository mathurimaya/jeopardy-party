# Eureka! MVP 2

*Date: 2026-12-16 00:18*
*Session: 2026-12-16T001824-eureka-mvp-2*

## Problem
Eureka! MVP 1 plays a full game and lets hosts edit text and ask AI for one clue or one replacement category, but it is not ready for the two real parties ahead. Editing a category is clunky: there is no column-level panel, no undo or redo, an AI replacement silently overwrites work, and there is no flow for writing a custom category. Boards feel bland, because the starter bank is small and plain, with no wordplay categories or difficulty levels. And the app is not party-polished: it has no logo or real look and no sound effects. (Phones sleeping mid-game and the lack of image or video clues are also gaps, but they are accepted risks for both parties and are scheduled after them.)

## Goal
Make Eureka! party-ready and sparkly for two real game nights: Mathuri's sister builds and hosts her own Christmas board on Dec 26, 2026, and Mathuri's party on Dec 28, 2026 runs a full game, both on an app that looks and sounds like Eureka! and with boards that feel clever.

## Success metrics
- **leading indicators** (observable while the work is in flight, predict the outcome):
  - Tier 1 is live on eureka.mathurimaya.com by Dec 24, 2026, and a full dry run (new look, category panel, undo/redo, a game played on TV and phone) finds no blocking bugs.
  - Tier 2 is live by the evening of Dec 27, 2026.
- **lagging indicators** (the outcome itself, observable only after it has occurred):
  - Mathuri's sister builds and hosts her Dec 26 game without asking Mathuri for help.
  - The Dec 28 party completes a full game (2 rounds + Final Round) with no restarts.

## Assumptions
*Ordered highest to lowest risk; the riskiest entry is marked `(R)`. Each entry carries the challenge gate's confidence rating.*
- Live play holds up on both nights even though it has only been tried with 1–2 devices: about **25 players** at the sister's Dec 26 party (well above the 1–10 the MVP was designed and tested for) and 5 at the Dec 28 party, on home Wi-Fi, with TV audio, phones that may sleep, and a Final Round that has never been run live (premortem: "party-night breakage"). (R) (low)
- Fixes found in the Dec 16 and Dec 26 tests fit in the days before the next date (Dec 16 → Dec 24 dry run; Dec 26 → Dec 28 party, two days). (low)
- The Eureka! look can be scoped so it does not crowd out the category panel before the Dec 24 dry run; it is goal 1 and needs Mathuri's taste and approval for the logo. (medium)
- Mathuri's sister can sign in, edit a board and host without help, once her email is on the approved list. (medium)
- AI category fill (type an idea, get 5 clues) is good enough to accept with light edits, and the $10 Claude credit covers both parties' editing. (medium)
- Free tiers (Vercel Hobby, Supabase free) cover both parties; video is in Tier 3, so storage is not at risk before Dec 28. (high)

## Constraints
- **Dates are fixed:** Dec 26, 2026 (sister) and Dec 28, 2026 (party). Scope moves; dates don't.
- **Free tiers only:** Vercel Hobby, Supabase free, about $10 of Claude API credit (no auto-reload). Hosts stay invite-only.
- **Original IP relaxed for private parties:** music licence is Mathuri's call for private use, revisited before anything goes paid. Clue text is always written fresh, never copied from the show or J-Archive (category formats are fine to borrow).
- Carried over from MVP 1: browser only; players never make accounts; the host screen stays separate from the TV, which never shows answers; Claude builds, Mathuri decides; commits, pushes and live database migrations need Mathuri's approval.
- **Tiers are Mathuri's planning layer.** Each tier holds several small goals with one objective each; each goal becomes Stride tasks. Mathuri moves a tier's goals to Ready herself; nothing auto-refills.
- **Nothing is cut.** Every goal in Tiers 1–3 is a must. Work runs in strict priority order, goals 1 to 14, regardless of tier; the tiers only mark which date each goal is aimed at.

## Non-goals
- **Editing a live game:** for MVP 2 the host ends the game to edit it; mid-game editing is backlog.
- **Saved personal categories and clues per account:** useful, but not needed for either party.
- **Testing at 25-player scale before Dec 26:** Mathuri can rehearse with about 3 phones; a 25-device test isn't practical.
- **The post-MVP list:** paid plans, clue text on phones, $0 players in the Final Round, sharing or co-hosting, 3+ rounds, custom themes per game, player profiles.

## Outcome
Two good game nights. On Dec 26 Mathuri's sister signs in on her own account, builds a Christmas board using the category panel (renaming, AI-filled categories, a few custom clues, undoing a mistake), and hosts about 25 guests on a TV that looks unmistakably like Eureka!. On Dec 28 Mathuri hosts 5 guests through a full game with a richer, cleverer clue bank, sound effects and her chosen Final Round music, with no restarts. Afterwards, Tier 3 and the backlog sit sorted in Stride, ready to pick up when there are tokens.

## Sketch
**Tier 1: "My sister can build a board that looks like Eureka!"** (live by Dec 24)
1. **Eureka! look:** logo, colours, fonts, board and clue-reveal styling, consistent buttons across TV, host and phone screens.
2. **Dec 16 test fixes:** whatever the work-team test turns up.
3. **My Games tidy-up:** Edit board button matches the others; a new game opens straight in the board editor; a Live badge, with "End the game to edit it".
4. **Category panel:** clicking a column opens a panel to rename the category, type an idea and have AI fill its 5 clues (with a "this resets the clues in this category and loses your changes" warning), or write a custom category and clues by hand. Replaces today's inline rename and "Suggest replacement category". Saves all-or-nothing.
5. **Undo/redo + shortcut:** buttons at the top right; Ctrl+Z to undo, Ctrl+Y / Ctrl+Shift+Z to redo.

Theming for Dec 26 stays as the existing Christmas option.

**Tier 2: "The party feels like a show"** (live by Dec 27 evening)
6. **Clue bank 2.0:** more categories, wordplay formats (Ends with Y, Before & After, Rhyme Time, hidden words, starts-with-a-letter), difficulty levels. Mathuri reviews new categories.
7. **Fixes from Dec 26.**
8. **Final Round music:** Mathuri's YouTube track, starting when the Final Round clue shows.
9. **Sound effects:** buzz, correct, incorrect, winner.

**Tier 3: after the party**
10. **Phones stay awake** (plus how-to-play polish).
11. **Theme list and whole-board theme generator:** Future 1.0 is a list of popular themes (baby shower etc.); Future 2.0 types any theme and generates the whole board. The Christmas/mixed choice moves out of New game into this.
12. **Image clues:** upload a photo to a clue; it shows in the TV reveal.
13. **Video clues:** upload with limits; TV playback with play/pause/replay from the host.
14. **30-day clean-up** of player names and scores.

**Backlog (untiered):** a test database and a run of the full-game automated test; review leftovers (logged minor bugs and test gaps); editing a live game; saved personal categories; the post-MVP list.

**Order:** goals 1–14 run in strict priority order and none is cut. If tokens run short, work simply pauses at the next goal in line.

## Open questions
- Does the TV lobby and scoreboard fit about 25 names legibly? Not tested; Mathuri decides whether that becomes a fix before Dec 26.
- The YouTube link for the Final Round music (needed for goal 8).
- How difficulty is set (per game, per round or per category); decided while building goal 6.
- What "end the game to edit" resets: the session only, or also played clues and scores.

## Design challenge
- **Blind spots:**
  - Sister's party is about 25 players, above the 1–10 design range: the TV lobby grid and scoreboard, and the Final Round reveal of 25 players, are untested at that size.
  - "Phones stay awake" sits in Tier 3, though party-night breakage is the top risk.
  - The Final Round has never been run live; Mathuri plans a rehearsal with about 3 phones if possible.
  - The logo needs Mathuri's taste and sign-off, so goal 1 can't run unattended overnight.
  - The sister's email must be on the approved list before Dec 26.
- **Alternative A (reliability first):** move phone wake and a full multi-phone rehearsal into Tier 1 and push the look to Tier 2.
- **Alternative B (light look):** Tier 1 gets only a logo plus a colour and font pass; full styling of every screen waits until after the party.
- **Trade-off comparison:**
  - *Cost:* all three about equal in money ($0); B uses the fewest tokens before Dec 26, the proposed plan the most.
  - *Risk:* A carries the least party-night risk; the proposed plan the most, because the look comes first and reliability items sit in Tier 3.
  - *Complexity:* B is simplest; the proposed plan and A are similar.
  - *Timeline:* B frees the most time for the category panel before Dec 24; A delays the sparkle.
  - **Decision:** Mathuri keeps the proposed plan ("challenge nothing"); it seems to work fine already, and she'll rehearse with about 3 phones if possible.
