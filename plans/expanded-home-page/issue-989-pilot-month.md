# Plan: Say on the home page that the pilot launches in January 2027 (issue #989)

Risk tier: Low. Static copy and markup on one page, no logic, API, storage or script. It is easy to undo, and it goes live only when someone deploys `open-sites`.

Domain skills: humanizer, not applicable because the maintainer settled the wording. impeccable, not applicable because the pattern is planned here from existing tokens and gets recorded in `DESIGN.md`. chrome-devtools-mcp, or Playwright, invoke for the live drive. frontend-design, not applicable because nothing is redesigned. Authentication, API, data, payments and email skills, not applicable because none of that changes.

## Acceptance criteria

1. The home page says "The OPEN pilot is launching in January 2027. Read the pilot notice". The link opens `https://github.com/openpickleball/.github/blob/main/PILOT.md` in a new tab, with `rel="noopener"` and the hidden "(opens in a new tab)".
2. At normal text size it is fully on the first screen, before any scrolling, on phones and desktops, in portrait and landscape.
3. The last Next item in Where we are says "Open the pilot in January 2027, with the first leagues and apps sending real results".
4. It is static: no close button, no script and no storage name.
5. It never covers the wordmark, the `h1`, the two hero links, the nav, Sign in or the theme toggle, and the teaser is as tall as before.
6. It reads well in both themes (text at 4.5 to 1 or more, over any part of the ball), works with a keyboard and a screen reader, and stands still with reduced motion. Nothing scrolls sideways at 320px with 200% text.
7. Nothing says or suggests that official ratings launch in January. The lines that say accounts and matches will be erased stay as they are.
8. The "no dates" rule in `site/AGENTS.md` and in the comment in `index.html` allows this one date, and `site/AGENTS.md` says when to change or remove the announcement. `plans/expanded-home-page/plan.md` records the decision. `site/DESIGN.md`, its sidecar and `site/PRODUCT.md` match.
9. The page and its docs agree with the "pilot rating" words from #991, and with the screenshots from #992. Both merged into `main` during this work, and this branch was rebased onto them.

## Files that change

- `site/public/index.html`
- `site/AGENTS.md`, `site/PRODUCT.md`, `site/DESIGN.md`, `site/.impeccable/design.json`
- `plans/expanded-home-page/plan.md`

`src/input.css` doesn't change.

## Order of work

### 1. The announcement, in `index.html`

It is a small panel at the bottom of the teaser, over the ball, right after the first `hero-copy` div and before the teaser's `</section>`:

```html
        <!--
          The pilot announcement, at the bottom of the first screen. The teaser can be taller than the screen (a
          short laptop window, a phone on its side), so it sticks to the bottom of the window. The row it sits in
          keeps it off the copy above. It has its own background because the ball behind it is light and dark.
          It has no hero-copy class: that fade would hide the link while it is still mid-screen and can be focused.
          Change or remove it when the pilot opens, or once January is no longer realistic (see site/AGENTS.md).
        -->
        <div class="row-start-3 flex flex-col justify-end">
          <div class="sticky bottom-0 px-gutter pt-3 pb-6 short:pb-3">
            <p class="mx-auto w-fit max-w-md rounded-lg border border-line bg-surface px-5 py-3 text-center leading-normal text-balance md:max-w-none">
              The OPEN pilot is launching in January 2027.
              <a
                href="https://github.com/openpickleball/.github/blob/main/PILOT.md"
                target="_blank"
                rel="noopener"
                class="text-secondary underline underline-offset-4 hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
                >Read the pilot notice<span class="sr-only"> (opens in a new tab)</span></a
              >
            </p>
          </div>
        </div>
```

The panel first had the `hero-copy` class, like the copy above it. Review found that the class fades it out by 45% of the exit, while the panel, which starts at the bottom of the window, is still mid-screen. Its link was then invisible but still clickable, and Shift+Tab from "Read the charter" showed the focused link and its ring at about a quarter strength. So the class went. The panel has no exit effect of its own and scrolls away with the teaser.

On the teaser `<section id="top">`, `overflow-hidden` becomes `overflow-clip`. `overflow: hidden` makes the section a scroll container, and `sticky` would then stick to the section, not the window.

### 2. Where we are, in `index.html`

The last Next item gets "in January 2027" (criterion 3). The section's comment, "no dates and no method", says the pilot's month is the one date allowed.

### 3. The docs

#991 and #992 merged during this work, so the exception goes into the "no dates" rules themselves, in a few words: "no dates except the pilot's month". openpb.org was already deployed with the "pilot rating" words, so this change needs a deployment of its own.

- `site/AGENTS.md`: the exception in the "Only say what is true today" bullet, the announcement in the home page bullet's list of what the teaser holds, and a new bullet after the "A time-bound line on the page" bullet. It says what the pilot announcement is and where it sits, that the last Next item of Where we are gives the same month and both change together, that it is static (a close button would need a storage name, which the Privacy Policy has to list), that it must never suggest that official ratings launch then, and when to change or remove it: when the pilot opens, or as soon as January is no longer realistic, followed by a deployment of `open-sites`, because the line goes stale by itself.
- `site/PRODUCT.md`: the exception in the "Only say what is true today" bullet.
- `site/DESIGN.md`: a "Pilot announcement" component after Partner entry (Surface panel, Line border, 0.5rem corners, body size, centered, sticky at the bottom of the teaser, and why it has a background). Correct what becomes wrong: the Teaser layout line, the teaser exit, "There are no dates" in Status marks, "no dates" in the last Don't, the places listed for "Read the pilot notice", and the rule against boxed sections on the home page, which gets this as its one exception.
- `site/.impeccable/design.json`: the same changes, with the component as a new entry in `components`. Keep it valid JSON.
- `plans/expanded-home-page/plan.md`: Decision 24, the announcement in the Hero copy, and the new last Next item. The decision names what the date depends on (comments close January 19, 2027, the outcome is recorded on openpickleball/.github#63, and the reset in backend#711 comes before the opening), and that openpickleball/.github#89 must be in before the page is deployed, or on the same day.

## Risks

- **A date that slips.** The announcement goes stale by itself. `site/AGENTS.md` says when to take it down.
- **The ball behind the text.** It runs from near white to black, so text straight on it fails contrast. The panel has its own background.
- **Large text on a phone.** At 200% text the wordmark, headline and links fill the first screen, and the announcement comes right after them. The alternative covers the links.
- **Not chosen:** a bar at the top of the page, because Sign in and the theme toggle are fixed there. A line under the hero links, because that row is already full at most sizes (Decision 18). A close button, because it needs a storage name.

## Proof

`site/` has no automated tests. CI builds it (`teaser-build`). The live drive covers the criteria, on the built page, with Chromium and WebKit where they differ:

- Sizes 320x568, 390x844, 568x320, 844x390, 768x1024, 1024x600, 1366x650, 1440x900, 1920x900 and 2560x1080, in both themes: the announcement's box is inside the window at scroll 0 and overlaps none of the elements in criterion 5, and `#top` is as tall as on `origin/main`.
- 320px and 390px with the root font size at 200%: no sideways scroll and no overlap.
- Tab order and the focus ring on the link, its accessible name, the scroll exit with and without reduced motion, and the header bar once it shows.
- At 1440x900, 1366x650, 390x844, 568x320 and 320x568, in both themes: the panel stays at full opacity at every scroll step until it leaves the window, and Shift+Tab from "Read the charter" shows the link and its ring at full opacity, inside the window. At normal text size it never passes under Sign in or the toggle before the header bar shows. At 200% text on a phone it does for a short way, as the wordmark, the `h1` and the hero links already do on `origin/main`.
- The drive runs on the branch as rebased after #991 and #992 merged, against a fresh build of `origin/main`.

Measured before the plan, in a scratch copy with this markup (Chromium): on screen at all ten sizes, the same `#top` height as `origin/main` at each, and no sideways scroll. Without `sticky`, it was below the first screen at 1366x650, 844x390 and 568x320, where the teaser is taller than the window on `origin/main` too. `sticky` directly on the grid item overlapped the links at 200% text, so the sticky box sits in a wrapper that fills the row.
