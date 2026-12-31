# Plan: Web decks on openpb.org, starting with partners (issue #1037)

**Status:** active. The partner deck is built. Decks for organizers, players and donors come later, each with an issue of its own.

## Goal

`openpb.org/deck/partner` persuades developers of pickleball apps and platforms to connect to OPEN. It is presented live and sent as a link, so it makes sense without a speaker. A partner leaves knowing what OPEN is, what problem it solves, what they can connect, how to get approved and what to do next.

## Steps

- [x] The deck styles and script, reusable by later decks
- [x] The partner deck, its QR code and `/go/partner`
- [ ] Check the live page after the merge (see Proof)
- [ ] Update the deck when the pilot opens (see below)

## Where each claim comes from

Checked on December 31, 2026. "Docs" is partner.openpb.org.

| Slide | Claim | Source |
| --- | --- | --- |
| 1 | Free forever, no cost to connect | `CHARTER.md` (Free), Docs home (Free, always) |
| 1 | Run by volunteers | `PILOT.md`, Docs Start here |
| 1, 5 | The pilot launches in January 2027, and no real results before it opens | `PILOT.md` |
| 1 | Pilot ratings are unofficial and can change | `PILOT.md`, Docs home |
| 2 | One shared rating, public code, no company owner | Docs Start here and home (Why partner with OPEN) |
| 2 | Not exclusive | Docs Start here (Can we use other rating systems too?) |
| 3 | All five work in the sandbox, and the status of each in production | Docs home, Quick start, Integration guide, Account linking |
| 4 | The four steps | Docs Getting approved |
| 4 | Free for every partner | Docs home (Free, always) |
| 4 | Money buys no say over ratings | `CHARTER.md` (Community-run), `GOVERNANCE.md` (donors, grant makers and sponsors get no seat or say) |

The three problems on slide 2 are the maintainer's argument, not sourced facts. They name nobody.

## Update when the pilot opens

- Slide 1, the panel: "The pilot launches in January 2027." If January is no longer realistic, change it then.
- Slide 1, speaker notes: "will send real match results" and the line on the opening day.
- Slide 3: Submit match results, "When the pilot opens". It becomes "With production access", plus each organizer's permission.
- Slide 4, Go live: "Send matches when the pilot opens."
- Slide 4, speaker notes: "During the pilot, OPEN expects to review a request within a few days."
- Slide 5: "The pilot launches in January 2027. Until it opens, don't send real match results."

These change at other times:

- Slide 3, "Not on yet": when OPEN turns rating cards on in production.
- Slide 3, "a second approval": if Log in with OPEN no longer needs its own.
- Slide 4, speaker notes on the API requests: when the app gets a screen for them.
- Slide 1, "unofficial and can change", and its notes on the steward: when the board is seated and approves official ratings.

## Decisions

Approved by the maintainer on December 31, 2026.

1. **`/go/partner` is a small page that forwards at once**, like `/about/`. It works without JavaScript and leaves `.do/sites.yaml` alone. A real 301 would need a rule there. The QR code holds this address, so its destination can change later.
2. **`noindex`, and not in the sitemap.** The partner docs should be the search result. Link previews still work.
3. **The slides are one long page, and a script shows one at a time on a wide window.** So phones, large text, zoomed pages and a browser without JavaScript all get something readable. No slide framework.
4. **The labels on slide 3 are the status in production**, because everything works in the sandbox.
5. **"Every partner gets the same terms" is not on the deck.** No source says it, and approval differs: one moderator for an app that a verified organizer owns, two for a platform.
6. **"No company owner" and "run by volunteers", not "no company in control" and "community-run".** The founder is interim steward until the board is seated.
7. **The `N` key can be turned off** in the bar while the notes are open, because WCAG 2.1.4 asks for that with a single letter key. A Notes button does the same thing.
8. **Paper is always ivory and has no ball.** The picture's crops follow the window, and Chromium mixed them up in the PDF.

## Proof

On the built page, in Chromium and WebKit, with Playwright:

- Nothing scrolls sideways or is cut off at twelve window sizes from 320 x 640 to 3840 x 2160, at 100% and 200% text. At 100% text no slide scrolls on a wide window and the bar covers no text.
- Keys, buttons, swipe (Chromium), `#3`, notes, the switch for `N`, focus after a slide change, a window that gets narrow, and the page without JavaScript.
- The PDF has five 16:9 pages in both themes and without JavaScript (Chromium).
- OpenCV reads `https://openpb.org/go/partner` from the last slide in every screenshot.
- axe finds no WCAG A or AA violation in either theme.

Screenshots of the five slides at 1920 x 1080, 1366 x 768 and 390 x 844, in both themes, are in `design/partner-deck/`.

After the merge, on openpb.org: both addresses with and without the slash, `/go/partner`, the QR code with a phone, and a link preview.
