# Eureka! MVP

*Date: 2026-12-12 17:22 UTC*
*Session: 2026-12-12T172245-eureka-mvp*

## Problem
Running a quiz-show-style trivia night at a party today is clumsy. With a PowerPoint or printed board there are no real buzzers or scoring: people shout to buzz in, argue about who was first, and someone keeps score on paper. Building a custom board (categories, clues, answers) by hand takes hours. Existing party apps don't fit: Kahoot is a multiple-choice quiz and Slido is audience Q&A, so neither offers a category/value board with clue picking, buzzing in, wager clues and a written final round.

## Goal
A party-ready host tool. Anyone, starting with Mathuri and her sister, can host a live quiz-show trivia night from a laptop and a TV, with guests' phones as buzzers and no app downloads. Players join by QR code or game code with just a name. Hosts log in, schedule games, and run them from a host control screen that is separate from the TV display. During the MVP, host accounts are **invite-only**: only email addresses Mathuri approves can sign up.

## Success metrics
- **leading indicators** (observable while the work is in flight, predict the outcome):
  - A full 1-player game (login → create game → launch → play Round 1, Round 2 and the Final Round) runs start to finish with no errors before the Dec 14, 2026 test.
  - At the Dec 14 (boyfriend) and Dec 16 (work team) tests, every player joins via QR or code **without needing help**. There is no join time limit; the host starts the game when ready.
  - The Dec 16 test runs a game whose clues were modified (text edits and/or AI-suggested replacements) before launch.
- **lagging indicators** (the outcome itself, observable only after it has occurred):
  - Mathuri's sister creates and hosts her own customized game on her own account on **Dec 26, 2026**.
  - A full game (2 rounds + Final Round) is completed at Mathuri's **Dec 28, 2026** party with no restarts.
  - Within a few months, people outside the family ask to use or host Eureka!, which signals a paid version is worth building.

## Assumptions
*Ordered highest to lowest risk; the riskiest entry is marked `(R)`. Each entry carries the challenge gate's confidence rating.*
- The Dec 14 and Dec 16 tests surface the serious bugs early enough, and building to four dates in 16 days does not leave each piece half-tested so that the Dec 28 party hits bugs found too late to fix (premortem: "rushed scope = buggy"). (R) (low)
- A server-decided first buzz over home Wi-Fi or cell data feels fair enough that guests don't dispute who buzzed first. (medium)
- AI-suggested clues and categories are accurate and fun enough that hosts mostly accept them with light edits, rather than rewriting them, which would make customizing as slow as writing by hand. (medium)
- Free tiers (Vercel Hobby, Supabase free, pennies of Claude API usage) cover party-scale use, including a handful of short video clues within about 1 GB of storage. (medium)
- Venue conditions (Wi-Fi, getting the display onto the TV, phones sleeping between clues) will not meaningfully disrupt play. Mathuri rates this low-risk. (medium)

## Constraints
- **Browser only:** no app installs. Players never create accounts (name only); only hosts log in.
- **Host sign-up is invite-only for the MVP.** Only email addresses Mathuri approves (her sister, her boyfriend and a few others) can create host accounts. This protects free-tier storage and AI budgets; open public sign-up comes with paid plans post-MVP.
- **Claude builds and maintains the code.** Mathuri is non-technical and owns product decisions, sign-ups and approvals. Her account sign-ups (Vercel, Supabase, Anthropic API key) are completed Dec 12, 2026.
- **The host screen must be separate from the TV display.** The host control view shows answers and must never be what the TV shows. This is a key requirement.
- **Dates:**
  - Dec 14, 2026: boyfriend test with login and a scheduled game, no clue editing.
  - Dec 16, 2026: work-team test with clue modifications. Narrowest fallback: AI-suggested replacements only, no image or video.
  - Dec 26, 2026: sister hosts her own customized game.
  - Dec 28, 2026: party.
- **Original IP only:** the name Eureka!, our own logo, look and music, with no trademarks, logos, fonts or theme music from the TV show. Mechanics (board, buzzing, wager clues, final round) are fine.
- **Tech stack:** TypeScript + Next.js on Vercel (free Hobby plan), Supabase (database, host auth, storage, realtime) and the Claude API (server-side only). Address: `eureka.mathurimaya.com` via one DNS record at Squarespace; no new domain.
- **Scale:** designed and tested for 1–10 players; 1-player games must work fully.

## Non-goals
- **Payments, paid plans and open public host sign-up:** a free vs. paid split and public sign-up are planned post-MVP; the MVP is free and invite-only for hosts.
- **Clue text on players' phones:** players read clues on the TV; phone display (for accessibility) is post-MVP.
- **Difficulty levels and 3+ regular rounds:** these add configuration surface the dates can't absorb.
- **Co-hosting, sharing games between hosts, and player profiles or history across games:** each host has their own account and games; scores don't carry between games.
- **Automatic answer matching:** answers are spoken aloud, and the host taps Correct or Incorrect for whoever buzzed first.

## Outcome
Mathuri logs into Eureka!, opens a scheduled game (for example "Christmas Party 2026 · Dec 28"), and launches it. The TV shows a lobby with a QR code where guests' fun names pop up as they join. Mathuri runs the game from a separate host screen that shows the answers. Players buzz from their phones, the first buzz is shown everywhere, Mathuri taps Correct or Incorrect, scores update live, Double Down wagers and a 60-second written Final Round (music playing, host-chosen reveal order) close the game. Her sister has her own account and hosts her own customized game, with edited and AI-suggested clues plus image and video clues. A few other people start asking to use it, which signals a paid version is worth building.

## Concrete Example
**Mathuri, Dec 28 Christmas party, 8 guests.** *Trigger:* she wants a trivia game after dinner with Christmas-themed categories. *Current bad path:* she spends an evening building a PowerPoint board, guests shout to buzz in and argue about who was first, she tracks scores on paper, and the "final round" is people scribbling on napkins. *Desired good path:* the day before, she logs in, opens "Christmas Party 2026", types "Christmas" as a theme, accepts most of the AI-suggested categories and edits two clues (adding a photo to one). At the party she launches the game, puts the display tab on the TV and keeps the host screen on her laptop. Guests scan the QR code and join in seconds with fun names. Buzzers, scores, Double Downs and a 60-second written Final Round all run from their phones, and nobody touches paper.

## Sketch
- **Three views per live game:** TV display (no answers), host control (answers, judging, scoring), and player phone (buzzer, wagers, final answer).
- **Game rules:** 6×5 board; $200–$1,000 values in Round 1 and $400–$2,000 in Round 2; 1 Double Down in Round 1 and 2 in Round 2 (host-selectable). Negative scores are allowed. Only players above $0 enter the Final Round (60 s, typed answers, host-ordered reveal, lowest score first by default). Late joining is allowed; rejoining keeps name and score (same phone automatically, a new phone with host confirmation).
- **Formats:** 1 or 2 regular rounds; Final Round on or off.
- **Starter clue bank:** about 30 easier categories drafted with AI and reviewed by Mathuri; a new game is auto-filled at random.
- **Full detail:** `docs/requirements.md` (screen flows, decisions log, human to-dos).

## Open questions
- Exact video limits (size and length) and how many videos fit the free storage tier. To be set while building goal 5.
- Whether Dec 16 clue modifications include free-text edits or only AI-suggested replacements. Decided by build progress on Dec 15.

## Design challenge
- **Blind spots:**
  - If the host mirrors their laptop to the TV, the answers leak. The host view must be on a separate screen (now a constraint).
  - Browsers block audio until a click, so the TV display needs a one-time "enable sound" click or the Final Round music and videos will be silent.
  - Phones sleeping between clues can make players miss the buzzer opening.
  - There's no buffer between the Dec 26 features and the Dec 28 party.
  - The starter clue bank needs Mathuri's review before Dec 14.
- **Alternative A (secret host link, no login until Dec 26):** each game gets a private host URL, so there are no accounts for the Dec 14 test.
- **Alternative B (single-screen mode):** no separate control panel. Host controls are hidden on the TV view, and the host reads answers from a phone.
- **Trade-off comparison:**
  - *Cost:* all three are roughly equal ($0 on free tiers).
  - *Risk:* the proposed plan carries the most risk for Dec 14 because it has the most moving parts. Alt A has the least. Alt B risks answers showing on the TV.
  - *Complexity:* the proposed plan is the most complex (login and three synced views). Alt A drops auth. Alt B drops one view.
  - *Timeline:* Alt A and Alt B are faster for Dec 14, but Alt A defers the "My Games" scheduling Mathuri wants and Alt B weakens the separate-host-screen requirement.
  - **Decision:** keep the proposed plan (login, scheduled games, three separate views).

## Decomposition seams
1. **Dec 14 · Foundations & host accounts** — project setup and Vercel deploy, Supabase database, invite-only host sign-up (approved emails) and sign-in, My Games dashboard, create a game (name, date, format), auto-filled starter board from the starter clue bank.
2. **Dec 14 · Host & TV game flow** — launch game (join code + QR), host control panel (clue picking, open/close buzzers, Correct/Incorrect, score adjustment), TV display (lobby, how to play, board, flip-and-zoom reveal, scoreboard), Double Downs, Final Round with host-ordered reveal, winner screen.
3. **Dec 14 · Player flow & buzzer** — QR/code join, name entry with random fun names, waiting room, buzzer with server-decided first buzz, Double Down and Final Round wagers, 60-second typed Final Round answers, late join and rejoin.
4. **Dec 16 · Clue editing & AI** — edit category, clue and answer text; AI-suggested replacements for a clue or category; choose Double Down cells. Fallback: AI-suggested replacements only.
5. **Dec 26 · Images, video & themes** — image and video clue uploads with limits, TV playback with host play/pause/replay, theme-based AI generation of categories and clues.
6. **Dec 28 · Party-ready polish** — fixes from the Dec 14, 16 and 26 tests, original sounds and countdown music, how-to-play polish, `eureka.mathurimaya.com` DNS.
