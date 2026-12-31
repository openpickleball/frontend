---
name: OPEN Pickleball (openpb.org)
description: The public site at openpb.org. Black and ivory, one wordmark face, ruled lists.
# Paths are relative to this file's folder. Colors and fonts come from
# src/input.css. Type sizes and spacing marked "public/index.html" come from
# classes in that file. Values marked
# "Tailwind default" come from Tailwind's default theme, as do the font weights
# (400, 500, 600) and the line heights 1 and 1.5.
colors:
  primary: "light-dark(#f7f3e8, #000000)"
  secondary: "light-dark(#17150f, #ffffff)"
  muted: "light-dark(#4d493f, #bdbdbd)"
  line: "light-dark(#d8d1bf, #3d3d3d)"
  faint: "light-dark(#6c6658, #8a8a8a)"
  surface: "light-dark(#fcfaf3, #0d0d0d)"
typography:
  display:
    fontFamily: "Krona One, sans-serif"
    fontSize: "clamp(42px, 5.6vw, 80px)" # public/index.html
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.1em" # Tailwind default, tracking-widest
  headline:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "clamp(30px, 3.6vw, 48px)" # public/index.html
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.025em" # Tailwind default, tracking-tight
  hero:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "clamp(20px, 1.7vw, 24px)" # public/index.html
    fontWeight: 400
    lineHeight: 1.375 # Tailwind default, leading-snug
  title:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "1.25rem" # Tailwind default, text-xl
    fontWeight: 600
    lineHeight: 1.4 # Tailwind default, text-xl
  lead:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "clamp(17px, 1.5vw, 20px)" # public/index.html
    fontWeight: 400
    lineHeight: 1.5
  lead-compact:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "clamp(17px, 1.4vw, 19px)" # public/index.html
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "1rem" # Tailwind default, text-base
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "1rem" # Tailwind default, text-base
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Instrument Sans, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    letterSpacing: "0.14em"
rounded:
  lg: "0.5rem" # Tailwind default, rounded-lg
  full: "calc(infinity * 1px)" # Tailwind default, rounded-full
spacing:
  gutter: "clamp(20px, 4vw, 56px)"
  content: "1240px" # the wrap utility
  section: "clamp(72px, 11vw, 148px)" # public/index.html
components:
  button-primary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.primary}"
    typography: "{typography.button}"
    rounded: "{rounded.full}"
    padding: "0.875rem 1.75rem" # Tailwind default, px-7 py-3.5
  button-primary-hover:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.primary}"
  button-outline: # its Line border, Muted on hover, is in the sidecar's CSS
    textColor: "{colors.secondary}"
    typography: "{typography.button}"
    rounded: "{rounded.full}"
    padding: "0.875rem 1.75rem" # Tailwind default, px-7 py-3.5
  icon-button:
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
    size: "2.25rem" # Tailwind default, size-9
  icon-button-hover:
    textColor: "{colors.secondary}"
  text-link:
    textColor: "{colors.secondary}"
    typography: "{typography.body}"
  text-link-hover:
    textColor: "{colors.muted}"
  ruled-list-item:
    textColor: "{colors.secondary}"
    padding: "1.25rem 0 0" # Tailwind default, pt-5
  note:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    rounded: "{rounded.lg}"
    padding: "1.25rem" # Tailwind default, p-5
---

# Design System: OPEN Pickleball (openpb.org)

This file records the site in this folder as it is built today. File paths here are relative to this folder. The tokens come from `src/input.css`. The sizes and components come from the classes in `public/index.html`, `public/404.html`, `public/terms/index.html`, `public/privacy/index.html`, `public/organizers/index.html`, `public/flyer/index.html` and `public/deck/partner/index.html`, and the theme toggle from `public/assets/js/theme-toggle.js`. Values that are Tailwind defaults are marked as such. When the code and this file disagree, the code wins, and this file is updated in the same PR.

## Overview

**Creative North Star: "The Horizon"**

The site opens on one image: the curved surface of a pickleball rising like a planet out of black, with the OPEN wordmark above it. The rest of the page is plain: text on a page color, thin rules between sections and almost no decoration. The image already says "pickleball", so the type and layout can stay simple.

The page is one long read. The teaser fills the first screen. Scrolling down, the wordmark lifts away and the ball sinks and dims into the page color, so the black above it carries straight on into the sections below. Those sections are text in a wide column, or columns side by side in Players and organizers, Your data is yours, Who runs OPEN and Where we are, with lists ruled at the top of each item, except the checklist in Free, all of it and the entries in Partner platforms, which have no rules.

There are two themes, black and ivory, and both are complete. In ivory, the ball turns pickleball green on an ivory page. The system setting picks the theme until the visitor picks one with the toggle.

**Key Characteristics:**

- Two full themes, black and ivory, from one set of color tokens.
- One display face, Krona One, used only for the OPEN wordmark. Instrument Sans for everything else.
- The site is flat, with no shadows and no cards on the home page. The one panel there is the pilot announcement. Thin rules split sections and list items, except the unruled checklist in Free, all of it and the partner entries in Partner platforms.
- One filled button per screen. The only other button is an outline pill. Everything else is a text link.
- Only the teaser exit and the scroll reveal follow the scroll. With reduced motion the page stands still, except that the arrow still shifts 4px and the header still shows and hides, both without a transition.

## Colors

A near-monochrome palette: a page color, a text color, two greys for quieter text, a rule color and a panel color. Each token is written as `light-dark(ivory, black)`, so one token covers both themes. Which side applies follows `color-scheme` on the root.

### Primary

- **Page** (`primary`): the page background in both themes, and the text color on the filled button. Black in the black theme, a warm ivory in the ivory theme. It is also the `theme-color` meta value for each theme.
- **Ink** (`secondary`): the wordmark, headlines, links, the checklist in Free, all of it (text and check icon), the dots and rings in Where we are, the outline button's text and the filled button's background. White on black, a near-black brown on ivory.

### Neutral

- **Muted** (`muted`): body copy under a headline, the numbers in the promises list and the How it works steps, the About and For organizers nav links, the Sign in link, the footer text (its column labels are Ink), the filled button's hover and the outline button's border on hover. Most paragraph text on the page is this color.
- **Faint** (`faint`): fine print only, such as the footer's legal bar, the version line on the legal pages and the line in a partner's entry that says who owns it.
- **Line** (`line`): every rule and border: section dividers, the top rule on list items, the footer bar, the icon button ring, the outline button's border, and the borders of the note panel, the pilot announcement and the app screenshots.
- **Surface** (`surface`): raised panels. Today only the note at the top of the Terms and Privacy pages and the pilot announcement on the home page use it.

### Named Rules

**The Token Rule.** Every color comes from a token. Use `text-muted`, `border-line` and so on, never a hex value in markup. For anything else that differs between themes, use the `light:` variant.

**The Green Ball Rule.** Pickleball green appears only in the ivory theme's horizon image. The `#ball-green` SVG filter in `public/index.html` makes it: a gradient map from black to pickleball green. It is not a color token, and nothing else that OPEN draws on the page is green.

**The Partner Logo Rule.** A partner's logo keeps its own colors in both themes. It is never recolored, filtered or put on a panel, and its colors are used nowhere else.

**The QR Code Rule.** The QR codes on the flyer and the deck are black on white in both themes, never in the tokens, so a phone can read them.

## Typography

**Display Font:** Krona One (with sans-serif)
**Body Font:** Instrument Sans (with sans-serif), a variable font from 400 to 700, so bold is real bold.

**Character:** a wide, geometric wordmark over a plain, friendly sans. The wordmark is set in wide letter spacing (Tailwind's `tracking-widest`, 0.1em), and every other line is in the body face.

### Hierarchy

- **Display** (400, `clamp(42px, 5.6vw, 80px)`, line height 1): the OPEN wordmark on the teaser and the 404 page. The header and footer wordmarks use the same face at smaller sizes, and the flyer's follows the flyer's own length.
- **Headline** (500, `clamp(30px, 3.6vw, 48px)`, line height 1, tight tracking): each section title, and the title on the legal pages and the Organizers page. Kept to 20 characters wide. The large number over each How it works step uses the same size and weight, in Muted with tabular figures. It is Instrument Sans, never Krona One.
- **Hero** (400, `clamp(20px, 1.7vw, 24px)`, line height 1.375): the teaser's `h1` under the wordmark, and the 404 message.
- **Title** (600, 1.25rem, Tailwind's `text-xl`): the title of each list item that has its title on its own line, including each How it works step and each item in Nothing to give up and Your data is yours, and the number before each promise. The two part titles in Who runs OPEN, "Who can be listed" in Partner platforms and the list headings "Done" and "Next" in Where we are (`h3`) use it too, and so does a partner's name.
- **Lead** (400, `clamp(17px, 1.5vw, 20px)`, line height 1.5): the paragraph that opens What we promise (in Ink), the intro under its title, the intro under Free, all of it, the intro under Nothing to give up, the line "Send your matches. Pay nothing." (semibold, Ink) and the paragraph under it in For organizers and apps, the first paragraph under the Open-source title, the paragraphs in Who runs OPEN, and the intros under Partner platforms and Where we are. The second Open-source paragraph is Body size, at most `max-w-xl` wide.
- **Lead compact** (400, `clamp(17px, 1.4vw, 19px)`, line height 1.5): the line under the How it works steps (today's ratings are pilot ratings, for testing, and may change, then testing before anyone relies on an OPEN rating), the checklist and its closing line in Free, all of it, and the intro and the list of asks in Get involved.
- **Body** (400, 1rem, line height 1.5): list item text and everything else. The group labels "What you get:" and "The same for everyone:" in For organizers and apps are `h3`s at this size, semibold, in Ink.
- **Label** (400, 11px, 0.14em tracking, uppercase): the small uppercase headings over the footer columns. It is uppercase text, not small caps. It is in the body face, never the display face.

The legal pages and the Organizers page style their text with the `legal` utility: a 42rem measure, line height 1.65, `h2` at 1.375rem and `h3` at 1.0625rem. The flyer and the decks have sizes of their own (see Flyer and Deck).

### Named Rules

**The One Wordmark Rule.** Krona One sets the word OPEN and nothing else. Headlines, labels and buttons use Instrument Sans.

## Layout

- **Column:** content sits in the `wrap` column, at most 1240px wide plus the gutter on each side. The gutter is `clamp(20px, 4vw, 56px)`.
- **Teaser:** one screen tall (`min-h-svh`). A three-row grid puts the wordmark and headline above the ball's crest. The rows and the image's crop change with the aspect ratio, not the width: portrait by default, landscape from 1:1, wide from 2:1, and a short variant for screens 480px tall or less. The rows change for short screens only with landscape or wide (portrait has no short rows). Each render has the aspect ratio at the low end of its range, so wider screens crop only the top and bottom. The bottom row holds the pilot announcement, over the ball. The top row holds the wordmark, the `h1` and the two hero links, and nothing more: the lead does not fit in the teaser at most sizes (it overflowed at five of six sizes measured, see `../plans/expanded-home-page/`), so it opens What we promise instead. On any screen 480px tall or less, portrait too, the copy's spacing tightens (`short:`) so it stays in the row.
- **Sections:** stacked, each with `clamp(72px, 11vw, 148px)` of space above and below and a rule on top. In order: `#promises` (What we promise), `#how` (How it works), `#app` (In the app today: the title and a note, then two groups under `h3`s. For players is a ruled list of four phone screenshots, one column below `sm`, two from `sm` and four from `lg`, each a screenshot over its title and line. For organizers is a ruled list of three desktop screenshots, the title and line above the screenshot, and from `lg` in the left 4 of 12 columns beside it), `#free` (Free, all of it), `#players-and-organizers` (Nothing to give up and For organizers and apps, two columns from `md`, stacked below it with Nothing to give up first; the right column is `#partners`), `#platforms` (Partner platforms: the title and intro, a centered row of partner entries that wraps, then Who can be listed), `#data` (Your data is yours: from `md`, the title in the left 5 of 12 columns and the list and Privacy Policy link in the right 7), `#open-source` (Built in the open), `#who` (Who runs OPEN: the title, then two parts under `h3`s, from `md` side by side in 7 and 5 of 12 columns, Built to stay independent first), `#status` (Where we are: the title and intro, then Done and Next, from `md` side by side in 5 and 7 of 12 columns, stacked below it with Done first) and `#help` (Get involved: the intro, four asks, then the filled button and the email). The first section, `#promises`, has more space above it and no rule, because the teaser leads into it. It ends with its list and "Read the charter".
- **Lists:** one column below `md` (768px). From `md`, the How it works steps and the Built in the open list have three columns, the Free, all of it checklist has two, at most `max-w-4xl` wide, and Players and organizers has two columns across the full column, each with its own `h2`, their tops in line. The promises list stays one column of ruled rows. From `md`, each row puts the number and title in the left 5 of 12 columns and the promise in the right 7. Breakpoints are Tailwind defaults.
- **Measure:** intro paragraphs are at most `max-w-2xl`, and section titles at most 20 characters.
- **Header:** on the home page, 64px tall (`h-16`) and fixed. It is hidden while the teaser fills the screen and shows once most of the teaser has scrolled away. It also shows while one of its links has keyboard focus, and it stays visible without JavaScript. The nav has About (to `#promises`), For organizers (to `#partners`) and Get involved (to `#help`). Below `md`, it shows only Get involved. Sign in is not in the bar: it is a text link in the fixed top right corner beside the theme toggle (see Navigation), and the bar's right padding leaves room for it. Below `sm` the bar shows only the mark, and the wordmark text is for screen readers. When the page is narrower than 20rem, as on a phone with large text, the nav gets its own row under the mark, each row is 2.5rem tall, and the teaser gets more space on top (container queries, so they follow the text size). On the legal pages, the header is the same height but not fixed.

## Elevation & Depth

The site is flat. There are no shadows. Depth comes from the horizon image and from the scroll motion, not from raised surfaces. Three things stay fixed above the page on the home page. The header (`z-20`) is the page color at 80% over a medium backdrop blur. The theme toggle's row (`z-30`) sits above it, so the toggle stays reachable over the teaser. The skip link (`z-30`) is off screen until it gets keyboard focus. Panels, where they exist, are set apart with the `surface` color and a `line` border, not a shadow.

### Named Rules

**The No Shadow Rule.** Nothing on the site casts a shadow. Separate things with a rule, space or the `surface` color.

## Shapes

The site is mostly square. Sections and list items have no box at all, only a 1px rule on top. Round shapes are kept for things you press, plus the small status marks in Where we are: the filled and outline buttons are full pills, the icon buttons (the theme toggle, the GitHub link in the footer) are circles, and the status marks are a dot and a ring. The note panel on the legal pages and the pilot announcement have gently rounded corners (0.5rem, Tailwind's `rounded-lg`). The logo mark is drawn as a CSS mask, so it takes the text color in both themes.

## Components

### Buttons

- **Shape:** a full pill (Tailwind's `rounded-full`).
- **Primary:** the Ink color with Page-colored text, semibold, 0.875rem by 1.75rem of padding, followed by an arrow. It is the "Get involved" button, which opens the interest form.
- **Outline:** no fill, Ink text and a 1px Line border, with the Primary's type, padding, arrow and focus outline. The border turns Muted on hover. It is "Get in touch" in For organizers and apps, which opens the same form. "Try again" on the Organizers page is the same button with no arrow, because it goes nowhere. The Line ring is faint, most of all in ivory, so the label and arrow carry it, as on the footer's GitHub ring.
- **Hover / Focus:** the filled button's background turns Muted on hover (the outline button's border does), and the arrow moves 4px right. Focus shows a 2px outline in the Ink color, 4px out.
- **Icon button:** a 36px circle with a Muted icon that turns Ink on hover (the theme toggle). The footer's GitHub link is a 40px circle with a Line ring that turns Muted on hover.

**The One Button Rule.** A screen has at most one filled button. A second button on the page is an outline pill. Every other action is a text link. The skip link is also filled, but it stays off screen until it gets keyboard focus.

### Links

- **Text link:** Ink, underlined with a 4px offset. Hover turns it Muted.
- **Arrow link:** a link followed by "→" that moves 4px right on hover, used for "Get involved" in the header and on the filled button, and for "Get in touch" on the outline button.
- **Nav link:** small, with wide tracking. About and For organizers are Muted, turning Ink on hover. Get involved is Ink, turning Muted on hover, with an arrow.
- **Focus:** the wordmark links (header, teaser and footer), body links, the footer's GitHub link and the theme toggle show a 2px outline in the current color, offset 4px (2px on the toggle). The filled and outline buttons' 2px outline is Ink, offset 4px. The header's nav links and the footer's text links use the browser's own focus ring.
- **In-page text links:** "Read the charter", "See the code" (in Built in the open and in Get involved), "Licensing and trademark", "How OPEN is governed" and "Read the pilot notice" (in the pilot announcement, in Nothing to give up and in For organizers and apps) open GitHub in a new tab. "Read the partner docs" (in For organizers and apps) and "read how OPEN is built" (in Get involved) open OPEN's partner and developer sites in a new tab. "Privacy Policy", in Your data is yours, and "See the list", in For organizers and apps, stay in the same tab. A partner's logo and name are one link to its site, in a new tab, and info@openpb.org is a `mailto:` link.
- **Hero links:** "I'm a player" (to `#promises`) and "I run events or an app" (to `#partners`), under the teaser's `h1`. Two text links of equal weight, side by side, wrapping on a narrow screen. Neither is a button.

### Ruled list

This is the site's main pattern. Each item has a 1px Line rule on top. Most items then have 1.25rem of space, a Title and Muted body text. The rows in For organizers and apps, in Who runs OPEN and in Where we are, described below, are the exception. The promises list is an ordered list whose titles start with their number in Muted. The How it works steps are an ordered list with the number on its own line above the title, at the Headline size. Both numbers are hidden from screen readers, because the list gives the position. Nothing to give up and Your data is yours are ruled lists of three, each a Title over its body. For organizers and apps has two short ruled lists under group labels, with Body rows (`pt-4`) and no Title, and in "The same for everyone:" each row starts with a bold title inline. Built to stay independent, in Who runs OPEN, has the same Body rows with a bold title inline. The two lists in Where we are have the same Body rows, each opening with an icon (see Status marks below), under an `h3` at Title size that names the state. The promises list, the steps and the lists in Players and organizers, Your data is yours, Who runs OPEN, Where we are and Get involved carry `role="list"`, because Safari drops list semantics from a list with no markers (the checklist below does too). The Organizers page's list has the same Body rows, each a name in bold Ink over its OPEN Code in small Muted text. There is no box and no background, and only the Where we are rows have an icon. Lists that are part of a paragraph, such as the asks in Get involved, have no rules.

### Checklist

Free, all of it lists what is free as a plain checklist: no rule, no box, no background. Each item is a row with a check icon, then the text, both in Ink at the Lead compact size. The icon is an inline SVG stroke drawn like the theme toggle's icons (1.5 stroke, `currentColor`, `aria-hidden`), sized to the text (`size-5`). Every item has the same icon, so it carries no meaning of its own. It is the only unruled list in the page's sections whose items each start with an icon.

### Status marks

Where we are marks each item's state with an icon as well as its list heading, never with color alone. Done has a filled dot and Next an open ring of the same outer size (the dot's radius is 5, and the ring's is 4.25 with a 1.5 stroke, in a 24 unit box), both in Ink, `size-5`, drawn as inline SVG with `currentColor` and hidden from screen readers. Neither is a check, so a Done item does not read as one of the free things in the checklist above. There is one date, the month the pilot opens, in the last Next item, and no progress bar.

### Screenshot

In the app today shows the app in screenshots. Each one is an image in a simple frame: a 1px Line border and 0.5rem corners (Tailwind's `rounded-lg`), with no shadow and no device mockup. It is a picture of the app, not a card: nothing else sits inside the frame. Each shot has a capture for each theme, and only the one for the theme showing is displayed, so a dark shot never sits on the ivory page. A desktop shot shows a crop of the app's page column below `md`, so its text stays readable on a phone. The app's own colors, such as its green and red, stay inside the screenshots.

### Partner entry

Partner platforms shows each partner as the same entry: the logo, 128px tall (`h-32`), over the name at Title size, both in one text link, then one line in Muted on what it does. When someone who helps run OPEN owns or runs the partner, a small Faint line says so. The text is centered and at most `max-w-xs` wide, with no box, rule or background. The entries sit in a centered row that wraps (`flex-wrap`, 3rem gap), in order of name, and nothing moves by itself. The logo has an empty `alt`, because the name is text in the same link.

### Pilot announcement

One line at the bottom of the teaser that says when the pilot opens, with "Read the pilot notice" as a text link. It is a small panel: Surface background, Line border, 0.5rem corners, 1.25rem by 0.75rem of padding and centered Ink text at body size. It is as wide as its text, and at most `max-w-md` below `md`. It has a background because the ball behind it runs from near white to black, so text straight on it would fail contrast. The teaser can be taller than the window, so the panel sticks to the bottom of the window (`sticky`) until the teaser's end scrolls in. Its row keeps it below the hero links. With large text on a phone it comes right after them, partly or fully below the first screen. It has no close button and no motion of its own. It scrolls away with the teaser at full strength, because a fade would hide its link while it is still mid-screen and can have focus.

### Navigation

On the home page, a fixed bar with the mark and the OPEN wordmark on the left and the nav links on the right. It sits on the page color at 80% with a backdrop blur. The theme toggle and a Sign in text link (Muted, small, wide tracking, to the app in the same tab) are fixed in the top right corner on their own, so both stay reachable over the teaser while the bar is hidden. One `header` landmark holds the bar, Sign in and the toggle. Sign in is never filled or outlined, so Get involved stays the page's one filled button.

On the Terms, Privacy and Organizers pages, the bar is static, with a rule below it. It has the mark and wordmark, linking home, and the theme toggle inside the bar on the right. It has no nav links.

### Theme toggle

A sun in the black theme and a moon in the ivory theme. It flips whichever theme is showing, saves the choice in `localStorage` and crossfades the page with a view transition. A script in the `<head>` applies a saved choice before the first paint. Reduced motion switches at once.

### Note

A boxed callout on the Terms and Privacy pages: Surface background, Line border, 0.5rem corners, 1.25rem padding and Muted text. It says what applies today.

### Footer

On the home page: the mark and wordmark with a one-line description, then columns under small uppercase labels (Follow us, Build with OPEN and Contact), then a legal bar in Faint text with a rule above it. On the Terms, Privacy and Organizers pages, the footer is only the legal bar. It adds a Home link and has no Charter link.

### Flyer

`/flyer/` is one screen for a TV, read from across a room. It has the mark and the OPEN wordmark, the copy on the left and the QR code on the right, under "Scan to sign up. It's free." and over the address as a text link. There is no nav, toggle, footer, button, rule or motion.

Every size follows one length, `--u` in the `flyer` utility: 1% of the window's height, or 0.6% of its width if that is smaller. So the same layout fits 720p and 4K. The text is 3.5 of it, and at least 1rem. In the text's own size, the `h1` is 2.1 (500, tight tracking), each `h2` 1.4 (600), the wordmark 1.6 and the last paragraph 0.8. Headings are Ink and paragraphs Muted. The margin is 5% of the window on each side, and at least 20px. Lines are balanced, so none ends in a single word on a TV.

The QR code is the largest thing: 66 of that length, at least 16rem, and never wider than the page. It is black on a white panel in both themes, because a phone reads that best. The panel is the code's own quiet zone, with square corners and no border.

The two columns need a window at least as wide as it is tall and 48rem of room (a container query, so it follows the text size). Otherwise the page is one column, with the QR code last.

### Deck

`/deck/partner/` is five slides. The styles are for any deck. On a wide window (48rem by 30rem or more, and at least 5:4) one slide fills the window. Anywhere else, and without JavaScript, the slides are one long page with a Line rule between them and "1 / 5" over each.

Every size in a slide is in em. On a wide window the text is 3.3 of `--u`, which is 1% of the height of the largest 16:9 slide that fits, and at least 1rem. Elsewhere it is 1.125rem. The `h1` is 2.8 (500, tight tracking), each `h2` 2.2, the small print 0.75.

The parts are the cover (the text over the ball, lowered to the bottom, with a pilot panel like the teaser's), a pair of ruled lists whose rows line up, ruled rows with a status on the right, numbered steps ruled on top, and the last slide with the one filled button, the addresses and the QR code. A status has the filled dot or open ring from Status marks: a dot for what production access opens today, a ring for what waits.

The mark, the wordmark and the theme toggle are on top. The bar at the bottom right is a Surface pill with a Line border: Notes, previous, "1 / 5" and next. The speaker notes take the bottom third of the window, and the slide shrinks so they never cover it. A new slide fades in over 0.25 seconds, and at once with reduced motion.

On paper each slide is a 16:9 page in ivory, with the wordmark on top and no ball, bar or notes.

### Horizon (signature)

The teaser image. One render per aspect ratio (tall, land and wide), in AVIF and JPEG at several widths. The image's crop holds the ball's crest at the same height across sizes. In the ivory theme, the `#ball-green` filter is a gradient map from black to pickleball green. It removes the color, then maps dark to light onto near-black through to a yellow-green. Black stays near-black, so a circle mask per render hides the black around the ball and the ivory page shows through.

### Motion

The teaser exit and the scroll reveal follow the scroll. The rest runs on a click, a hover or the header's show and hide. Each motion has its own condition:

- **Teaser exit:** the wordmark, headline and hero links fade and lift 10vh. The pilot announcement has no effect of its own and scrolls away with the page. The ball sinks 30%, grows to 1.08 and dims (brightness 0.15 in black, opacity 0.15 in ivory). A gradient fades the ball's lower edge into the page color. Scroll-driven: it runs only where the browser supports CSS scroll-driven animations and reduced motion is not set.
- **Scroll reveal:** most section titles, intros, list items and closing lines fade up 32px as they enter the screen. Same condition as the teaser exit.
- **Glide:** clicking a hero link scrolls to its target (the `#promises` section or the `#partners` column) over 1.2 seconds with an ease-in-out curve, so the teaser exit plays, then moves focus to it. Both targets have `tabindex="-1"` for that, and no other element on the home page has one. It is a script. Reduced motion jumps.
- **Theme crossfade:** 0.5 seconds, ease-in-out, with a view transition where the browser has one. Reduced motion switches at once.
- **Arrow nudge:** the arrow after "Get involved" and "Get in touch" moves 4px right on hover over 0.2 seconds. Reduced motion drops the transition, so the arrow still moves 4px but at once.
- **Header show:** the home page header fades and slides 0.5rem into place over 300ms. Reduced motion drops the transition, so it appears at once.
- **Smooth anchor scrolling:** on the home page only. The Terms and Privacy pages have no `scroll-smooth`. On the home page, the skip link, the header's nav links and the wordmark links to `#top` scroll smoothly (`scroll-smooth` on the root, only without reduced motion). It does not need scroll-driven animations. `scroll-pt-20` (5rem) keeps the target clear of the fixed header. Reduced motion jumps.

Browsers without CSS scroll-driven animations, and anyone who prefers reduced motion, get the same page with the teaser and sections standing still.

## Do's and Don'ts

### Do:

- **Do** take every color from a token, and check each change in both themes.
- **Do** use Instrument Sans for all text except the word OPEN.
- **Do** split sections and list items with a 1px Line rule. Only the checklist in Free, all of it, the partner entries in Partner platforms and the flyer have no rules.
- **Do** keep one filled button per screen. A second button is an outline pill, and every other action is a text link.
- **Do** give every new motion a reduced-motion fallback that shows the same content standing still.
- **Do** prefer Tailwind's default scales. Use a bracket value only where the "Tailwind values" section of `AGENTS.md` allows it: a value that needs `env()` or `calc()`, with a comment saying why, or one of the values it lists as left on purpose.

### Don't:

- **Don't** use Krona One for headlines, labels or buttons.
- **Don't** add shadows, cards or boxed sections to the home page. The one exception is the pilot announcement, which needs a background because the ball is behind it.
- **Don't** add a second filled button to a screen.
- **Don't** add a color outside the six tokens. Pickleball green belongs to the ivory horizon only, the app's own colors stay inside its screenshots, a partner's logo keeps its own colors, and the QR codes on the flyer and the deck are black on white.
- **Don't** add graphics for ratings, data or a roadmap until they are published. Where we are is a plain list of what is done and what is next, with no dates except the pilot's month, no method and no chart. The one exception is the app screenshots in In the app today, which show the app as it is, labeled Pilot rating, with made-up players.
