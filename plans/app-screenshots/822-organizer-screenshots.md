# Plan: Retake the organizer screenshots (issue #822)

Risk tier: Low. Pictures and alt text on a static page, with no behavior changed.

Domain skills: none applies. No design, component, API or data model changes. The captures drive the app as it is.

## Why

The app release of 2026-12-27 has the rename from Events to Organize, the Event pages of #870 (frontend#964) and the Win by and Score cap lines (frontend#961). Checked that day in the scripts app.openpb.org serves. The three organizer screenshots on openpb.org are from before it.

## Acceptance criteria

1. `organizer-events` and `organizer-results-file`, light and dark, whole screen and page column, are new captures of the released app: "Organize" in the nav, and as the title or in the breadcrumb.
2. `organizer-dispute` too, because its whole screen pictures also say "Events" in the nav. The issue's comments suggest taking it in the same session.
3. The results file is recorded through the app's own review step. Its picture shows Game target, Win by and Score cap.
4. Every alt text is true of both themes' pictures: each number, name, state and button in it. The Organize one starts with "The Organize screen on a computer". The light and the dark one have the same text.
5. The captures meet "Replacing a screenshot" in `plan.md`: made-up data only, from the app running locally on a local backend, 1280 by 800 at 2x, no loading state, toast, open menu, focus ring or email address. No image is edited.
6. The files keep their names, formats, sizes and pixel sizes, so `srcset`, `width` and `height` stay as they are. No other image changes.
7. The home page, `site/AGENTS.md`, `site/PRODUCT.md` and `site/DESIGN.md` have no other mention of an Events screen.
8. No text says "Demonstration" for a rating in a new picture. If a rating shows, its label is "Pilot rating".

## Files that change

- `site/public/assets/img/app/organizer-{events,results-file,dispute}-{light,dark}-*`: 60 files (three shots, two themes, five widths, AVIF and JPEG).
- `site/public/index.html`: only the organizer alt texts that need it.
- This plan.

Not `site/AGENTS.md`, `plan.md` or any other line of `index.html`: #991 (for #911, open and on hold) changes them, and nothing here makes them false.

## Order of work

1. Seed a throwaway database on the backend at v0.3.0 (the live version) with the made-up players that #991's pictures use, on the same day, so the section stays consistent.
2. Run the app from this branch's `app/`, or a copy at aaa22880. The two differ only in the words for sign-in with a provider.
3. Capture the three shots in both themes. The results file goes up on the ladder's Event page: choose the file, Check the file, then Record in the review.
4. Look at each PNG. Export each at the widths above. Correct the alt texts from the pictures.
5. Build the site and look at the section in both themes, below and above `md`.

## Decisions

- The line beside the first picture, "Upload your event's results as a CSV file, then see which rows were recorded", stays. The app now has a review before it records, but the line is still true and is about the report that the picture shows.
- If the two new lines in the summary cut the last row of the report out of the picture, the page scrolls so that whole rows show, or the alt text says what does show. Nothing in the app or the made-up file changes for that. They did cut it, so both themes' pictures are scrolled down 54px: the breadcrumb, the summary and all five rows show.
- Where we are was checked against `ROADMAP.md` and the app on 2026-12-27. Nothing in it moves.

## Risks

- A seed is dated to the day it runs, so a capture on another day would have other dates than #991's pictures.
- Text spacing: headless Chromium needs `--font-render-hinting=none`.

## Proof

- `git diff --stat origin/main` lists only the 60 images, `index.html` and this plan.
- Each new image has the pixel size of the one it replaces.
- `pnpm build` in `site/` passes, and a local server shows all three pictures in both themes at 1280px and 390px.
- Each alt text is read against both PNGs.
