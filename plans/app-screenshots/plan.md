# App screenshots on openpb.org

**Status:** active

## Goal

openpb.org shows players and organizers what the app does today, with screenshots of the real app. Players see their ratings, Insights, rankings and how a score is confirmed. Organizers see a results upload, a dispute to settle and their Events. Every screenshot is of the app running locally with made-up players and events, and the page says so.

## Steps

- [x] Capture the app running locally with made-up players and events (`PUBLIC_API_MOCK=off`, a local backend and worker, ratings from the engine), in both themes, with animations off and data, fonts and charts settled. Phone shots are 390 by 844 at 3x, desktop shots 1280 by 800 at 2x.
- [x] Export the shots to `site/public/assets/img/app/` in AVIF and JPEG, at 400, 800 and 1170 pixels wide for phone shots, 1280, 1920 and 2560 for desktop shots, and 720 and 1440 for the crop of each desktop shot's page column (CSS pixels 408 to 1128 of the 1280 window).
- [x] The "In the app today" section (`#app`) after How it works, with four phone shots for players and three desktop shots for organizers.
- [ ] Review and merge. Deploy `open-sites`.

## Replacing a screenshot

No script or seed is kept. To replace a shot, capture the app with made-up data at the size above, in both themes, with no loading state, toast, open menu, focus ring or visible email address, and with the app's Demonstration labels in view. Export it in the formats and widths above under the same file names, so the page needs no change. Check every image in both themes. A capture taken with the pilot setting on (`PILOT_OPEN`, `plans/pilot-rating/`) shows "Pilot rating" labels instead, and "Test results" if the predictions show. The first captures with the new labels do need a change to the page: its alt texts and the section's intro say "Demonstration" or "demonstration rating" (see Screenshots in `site/AGENTS.md`).

## Decisions

1. **An exception to the rule on rating graphics.** `site/AGENTS.md` keeps graphics about rating data off the site until the rating method is published (`plans/expanded-home-page/`, Decisions 8 and 9). On December 16, 2026, the maintainer approved these screenshots as an exception, because they show what a player and an organizer can do in the app today. The exception covers only this section's screenshots. It does not allow copy or graphics that explain the rating method, its factors, scale or formula, and the copy beside the screenshots describes what a visitor can do, never how a rating is worked out.
2. **Made-up and labeled.** The players, clubs, organizers and events are made up, and the section's intro says so, along with the fact that every rating shown is a demonstration rating. The app's own Demonstration labels stay in every shot that shows a rating. Nothing in a capture is edited: a phone crop of a desktop shot (Decision 5) drops the side nav and the margins, never anything inside the page column.
3. **One section after How it works.** The first idea was player shots after How it works and organizer shots in the For organizers and apps column. That column is half the page from `md`, too narrow to read a desktop shot. One section, "In the app today", holds both groups under one note, right after How it works, which describes the same steps in words.
4. **Rankings and Insights are in.** The maintainer asked for them, so players see what they get beyond a number. The copy describes what each screen does and compares nothing (`plans/expanded-home-page/`, Decision 1). Compare (a record against another player) stays out to keep four player shots. It can replace one later.
5. **Readable on a phone.** Phone shots are shown one to a row below `sm`, at close to their real size. A desktop shot at phone width would be a quarter of its size, so below `md` each one is a crop of the page column instead (`<source media>`), which doubles the size of its text.
6. **The current theme's shot only.** Each shot has a light and a dark capture, in two `<picture>` elements with `light:hidden` and `hidden light:block`. The `light:` variant follows the theme toggle as well as the system setting, which a `prefers-color-scheme` media query alone would not. The hidden image is lazy and `display: none`, so it is not fetched until the theme changes.
7. **Simple frames.** A 1px Line border and `rounded-lg` corners, with no shadow and no device frame (`site/DESIGN.md`).
8. **Where we are, checked again.** `site/AGENTS.md` asks every PR that touches the page to check Where we are against `ROADMAP.md` and the app. On December 16, 2026, the results API (`POST /api/v1/partner/matches` and its bulk form) and the ratings API (ratings and rating history at `/api/v1/partner/`) were live for approved apps, as the backend's `docs/partners/match-payload.md` and `config/api.py` say, and `ROADMAP.md` lists both as built, with organizer tools to run events, upload results and settle disputes. Done gains the organizer tools and the APIs. Next drops "A results API for apps", and its stats item now names only what is still to come, stats in the API. Three lines that still said an API would come now say approved apps can send results: How it works, the For organizers and apps intro and "What you get".
9. **Only the images are kept.** The maintainer decided that the screenshots and the site change are all this work needs. The capture and export scripts and the seed data behind them were one-off, so they are not in either repository. "Replacing a screenshot" says what a new capture must meet.
