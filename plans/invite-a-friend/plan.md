# Invite a friend who isn't on OPEN yet (frontend#899)

**Status:** done

Risk tier: High. It is stateful UI whose share menu no test can really open, and it touches more than a few files on four surfaces.

Domain skills: `superpowers:test-driven-development`, invoke. `chrome-devtools-mcp:a11y-debugging`, invoke for the live drive. Impeccable and frontend-design, not applicable: the app's design system in `app/AGENTS.md` decides the look, and there is no new pattern. Backend, data, payment and email skills, not applicable: nothing is sent to the backend.

## Goal

A player who searches for a friend and finds nobody can invite them in two taps, from the record form, Players, and both pages in Simple view. OPEN sends nothing and stores nothing about the friend.

## Changed on 2026-12-28

There is no reset before the pilot (backend#711, frontend#778). The message now ends with "Today every rating is a pilot rating, and it can change." and says nothing about erasing or signing up again. The page a new player gets from the link says that matches are permanent. The rest of this plan is the record of the first version.

## Acceptance criteria

1. When a name search answers with nobody, "Invite them to OPEN" shows under the message, in four places: the record form (a player's own new match), Players search, Simple view's Record a match ("Someone else") and Simple view's Find a player.
2. A press opens the device's share menu with the message and the link. Where the device can't share, the same press copies both and says so. If the share menu fails, the player can copy instead. Closing the share menu says nothing.
3. The record form's draft is still there afterwards. The text there says that the friend needs an account before they can be added, and that the player can come back and finish.
4. A failed, rate-limited, offline, signed-out or held search offers no invite. Neither does an OPEN Code, whole or part, or a search whose players are all in the match already.
5. The message never holds the typed name. It says that every rating today is a demonstration, that all accounts and matches will be erased before the pilot opens, and that the friend will need to sign up again then. Nothing goes on the network, and no new cookie or storage name is added.
6. It works at 320px with 200% text, by keyboard and with a screen reader, in both themes.
7. Tests cover sharing, copying, a share the player cancels, and the draft.

## Decisions

- **It shows before the pilot opens** (Brad, 2026-12-23, on frontend#899). So the message says that all accounts and matches will be erased, and that the friend will need to sign up again.
- **The link is the inviter's profile,** `https://app.openpb.org/players/{code}` (`profileLink`, #898). A signed-out friend gets the welcome page there (#897), which says what OPEN is and repeats the notice about the erasure. A plain Create account link opens a bare form. After signing up in that tab, the friend lands on the inviter's profile (#896). A friend who was on OPEN all along, under another spelling or hidden from search, can sign in there. The link holds the inviter's OPEN Code and nothing else, as Share profile already does.
- **With no code known** (an account with no player, or its read is still out), the link is `https://app.openpb.org/account/signup`.
- **One message for every place:** "Join me on OPEN, the free, open-source pickleball rating system. Create an account and we can record our matches together. Today every rating is a demonstration. All accounts and matches will be erased before OPEN's pilot opens, so you'll need to sign up again then." It is a constant, so the typed name can't get in. `PILOT_NOTICE` says "We'll erase", which is wrong in a player's own message.
- **The press shares at once,** with no dialog, so it is two taps: Invite, then the person or app.
- **It never says that the friend isn't on OPEN.** They may be hidden from search or spelled another way. The text asks "Not on OPEN yet?".
- **In the record form the offer is in the page, not in the floating note.** The note goes when the box loses focus, which a tap on a button, a Tab or the share menu itself does. The offer stays until the text changes. While it shows, leaving the box doesn't add "Pick a player from the list": the message already says what to do, and the error would show up under a player's thumb. Submitting still shows it.
- **An answer that comes after the player left the box doesn't open the offer,** so nothing moves under a tap on another field. It shows when they return to the box.
- **Only a player's own new match has it.** An organizer's form keeps no draft, a correction's players are fixed, and Check your chance and Find even teams aren't about recording.
- **Text that may be an OPEN Code never gets it,** whole or part. A friend with a code has an account. How the text is searched is another question: `isCode` takes part of a code with a space, or with O for 0, for a name. So `nameNotFound` also stays false for text with any digit. A name with a digit then gets no invite, which is fine. "P Smith" and "P-J Harvey" get it.
- **Known limit: a code with no digit in it that reads like a name can still get the invite.** "P-" and a group of exactly four code characters is taken for a code ("P-ABCD EFGH", "P-ABCD EF"). "ABCD-EFGH" and "P ABCD EFGH" can't be told from names such as "Mary-Kate" and "P Jane Dean", so they count as names. The other way round, a few names pass a code's check by chance ("Mary-Jane" does) or look like part of one ("P-Smith"), and get no invite.
- **The offer is only ever about the text in the box.** New text takes it away at once, before its search is sent, in every place. In the record form the box then says "Searching…" at once, because "No players found" was about the text before. The engine does this after a name nobody has, so a slot with no invite gets it too. Simple view's Find a player searches only on Search, so its invite shows only while the box holds the text that was searched. The error over the field stays until Search is pressed, as before.
- **An error already under the box is checked again as the offer opens,** because it can be about the text before, such as a wrong check character. It is never done on the blur, so nothing moves under a press.
- **The slot's hidden status keeps the offer's text while the offer shows,** with or without focus in the box. It used to empty on the blur, so each return to the box, from the button or the share menu, put the same long text back for a screen reader to read again. A frozen test led to this ("replaces an error about the text before as it opens, and leaving changes nothing", in `record-form-invite.svelte.test.ts`). Its last line checks that the button doesn't move on the blur, but it runs without the app styles, where the hidden status takes up room. In the styled app the button never moved. The repeat is real there too, and `player-slot-invite-announced.svelte.test.ts` checks it with the styles.
- **The offer scrolls clear of the tab bar as it opens in the record form,** as the results list does. The live drive showed the button behind the bar at 390px. With large text both may not fit, so the box being typed in stays on the screen.
- **The typed name isn't kept in the draft,** as before. The players already picked, the settings and the scores are.
- **A refused match being fixed has its own sentence.** A reload or a return to `?fix=` starts from the refused copy again, over any change, so the promise for a new match would be false there. How a fix restores isn't changed.

## Files that change

Under `app/src/lib/`:

- `ui/share.ts` (new): `canShareData(data)` and `openShareMenu(data)`, the body of `canShareLink` and `shareLink` from `features/players/share-profile.ts`, which call it now. Behavior of Share profile is unchanged.
- `features/players/index.ts`: export `profileLink`.
- `features/find-players/player-search.svelte.ts`: `nameNotFound`, a state that is true only from a name search's empty answer until the next `query` or `#settle`. Set in the one place that settles `empty`, when `request.kind === 'name'` and the text can't be a code. A lookup's empty answer leaves it false.
- `features/find-players/invite.svelte.ts` (new): `INVITE_TEXT`, `inviteLink(code)`, the help sentences, and the `Invite` class: `label`, `sharing`, `copied`, `problem`, `byHand` and `press()`. It reads the code when pressed.
- `features/find-players/invite-friend.svelte` (new): the standard button (`Button`, outline, `size="sm"`, Lucide `UserPlus`) in an `@container`, its status region and its problem. `simple-invite.svelte` (new): the same with `SimpleButton` and `SimpleError`. Both read `myCode.code`.
- `features/find-players/index.ts`: export both below the engine (see its note on order), with the header comment.
- `features/find-players/players-search.svelte`, `simple-find-player.svelte`.
- `features/record-match/components/player-slot.svelte` (an `invite` prop, the sentence to show, empty by default for no offer) and `record-form.svelte` (passes one only with no `organizer`, `correcting` or `settling`).
- `features/simple-view/simple-player-picker.svelte` (an `invite` prop, the same sentence) and `simple-record-visit.svelte`, which passes it.

Docs: `app/AGENTS.md` (a bullet after Share profile, and the large text list), `site/AGENTS.md` (the invite's message joins the lines to change when the pilot opens).

## Words

- Button: "Invite them to OPEN". After the share menu failed: "Copy the invite".
- Under the message in both record forms: "Not on OPEN yet? They need an account before you can add them. The players and scores you've entered stay here until you close the app or sign out, so you can come back and finish."
- The same while a refused match is fixed: "Not on OPEN yet? They need an account before you can add them. The match as you first entered it stays on this device, so you can come back to fix it. Changes you make here aren't kept."
- Under the message on both search pages: "Not on OPEN yet? They need an account before you can find them here."
- Copied: "Invite copied. Paste it in a message to them."
- Share menu failed: "We couldn't open the share menu. Copy the invite instead."
- Copy failed: "Couldn't copy. Select the invite and copy it by hand.", with the message and link as selectable text under it. In Simple view, the same.

The copied text is the message, a line break, then the link. The share menu gets `{ text, url }`.

Each place's own live region also says the text under the message, so a screen reader hears that there is something to do. The button's results have their own live region, there from when the button shows. It is polite and atomic as a status is, with no role, because the page has a status of its own beside it. A message is scrolled into view, as in Share profile, and focus stays on the button.

## Order of work

1. `ui/share.ts` and Share profile on it, with its tests unchanged and green.
2. `nameNotFound` in the engine, with tests for every status.
3. `Invite` and the two components, with tests.
4. Players search and Simple Find a player.
5. The record form's slot, then Simple view's picker.
6. e2e, then docs.

## Risks

- **The slot's focus and blur rules are the riskiest step.** The offer must survive a tap, a Tab and the window losing focus to the share menu, and must not change a slot without `invite`.
- `find-players`, `players` and `record-match` import each other. `load-order.test.ts` guards the order.
- Home's first download is near its budget, and Home imports `players`. `pnpm check:size` checks it. The limit isn't raised.
- A page that is hidden while the share menu is open can be closed by the phone. The draft is in `sessionStorage` and is written on every change, so a reload brings it back. This isn't changed.

## Proof

| Criterion | Test |
| --- | --- |
| 1, 4 | `name-not-found.svelte.test.ts` for `nameNotFound` in each status and for text that may be a code, and `name-not-found-next-text.svelte.test.ts` for new text and codes with no digit. `simple-find-player-invite-edited.svelte.test.ts` and `player-slot-invite-next-text.svelte.test.ts` for text that isn't searched yet. Component tests on the four surfaces for empty and for the failures each one words. Where a surface has no component test of a failed search, the engine test and the rate-limited search in e2e cover it |
| 2 | `invite-friend.svelte.test.ts` and `simple-invite.svelte.test.ts`, on the same cases (`testing/invite-cases.ts`): share, cancel, failure then copy, no share menu, copy failure, one menu at a time |
| 3 | `e2e/invite-friend.spec.ts`: scores and a partner entered, nobody found, invite, then both are still there, also after a reload. The same in Simple view |
| 5 | The exact message and link in the unit and e2e tests, with a typed name that must not be in them, and no request while sharing |
| 6 | `e2e/invite-friend.spec.ts`: axe in both themes, keyboard only, and no sideways scroll at 320px with 200% text on the four surfaces |

A live drive must show the four surfaces at 390px and at 320px with 200% text in both themes, the share path with a stand-in share menu, the copy path, a cancelled share, and a rate-limited search with no offer. A real share menu and a real screen reader can't be run here, and the PR says so.
