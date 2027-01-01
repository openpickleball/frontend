# Split the app guide by area

**Status:** active

## Goal

`app/AGENTS.md` was 172,596 characters on 2026-12-31, and every session of Claude Code in this repository reads all of it at the start (frontend#1044). When this is finished, it is under 40 KB and holds only what every change needs. The rules for one feature are next to its code, and no bullet is longer than about 1,000 characters. Every rule is kept.

## How an agent finds a guide

Each area has two files in its folder:

- `AGENTS.md` has the rules.
- `CLAUDE.md` has one line, `@AGENTS.md`.

`app/AGENTS.md` lists the guides under "Guides by area", with what each covers and when to read it. That list is the way in for other tools, and for a change made from outside the folder.

### Evidence

From [the Claude Code docs](https://code.claude.com/docs/en/memory), read on 2026-12-31:

- A `CLAUDE.md` in a subdirectory loads when Claude reads, writes or edits another file in that subdirectory, not at the start.
- A relative import resolves from the file that has it, so `@AGENTS.md` finds the file beside it.
- Claude Code reads an `AGENTS.md` by itself only when there is no `CLAUDE.md` in the working directory or above it. This repository has one at its root, so each folder needs its own `CLAUDE.md`.
- A file that loads this way is cut at 40,000 characters in a session with a 200K context window, and at 150,000 or more with a 1M one. An imported file counts too. Claude gets the start and a note to read the rest.
- After `/compact`, a nested guide is gone until a file in its folder is read again.

Tested on 2026-12-31 in Claude Code, in a worktree of this repository. A guide with a made-up word and its one-line `CLAUDE.md` were put in `app/src/lib/features/clubs/` from the shell. Then the Read tool opened `components/share-club.svelte`, one folder further down. Claude Code added both files to the session right after it, the import included. A run of `claude -p` in a new session was not possible, because the command line tool was not signed in.

### Limits

- A file in `src/routes/`, `src/lib/mocks/` or `e2e/` doesn't load a feature's guide. Only the list in `app/AGENTS.md` leads there.
- Keep each guide under 40,000 characters, so it is never cut.

## Steps

One pull request for each area, each with an issue of its own. The sizes are of the text in `app/AGENTS.md` today, in characters.

- [x] Clubs: `features/clubs/` (frontend#1048)
- [ ] Insights: about 20,000, one bullet, in `features/players/`
- [ ] Players: about 25,000, in `features/players/`. Home, sharing, the player card, recaps, Compare, profile pictures, Profile visibility and emails. With Insights it is over 40,000, so the folder gets two guides, and its `CLAUDE.md` imports both
- [ ] Organizer: about 19,000, in `features/organizer/`. Events, results files, uploads, disputed voids, held matches, verification, closing, platforms, members, the public list and invites
- [ ] Auth: about 9,500, in `features/auth/`. Sign-out, the welcome at a link and sign-in with a provider
- [ ] Linking: about 4,500, in `features/linking/`. Log in with OPEN and Connected apps
- [ ] Matches: about 8,000, in `features/matches/`, with `features/same-teams/`. The match page, disputes, the same teams twice and what a match did to a rating
- [ ] Community: about 6,000, in `features/community/`
- [ ] Match chance: about 5,000, in `features/match-chance/`. Check your chance, Try a score and Find even teams
- [ ] Simple view: about 6,000, in `features/simple-view/`
- [ ] Smaller areas: the app shell (8,500, `src/lib/ui/app-shell/`), charts (3,500, `src/lib/ui/chart/`), find players (3,500, `features/find-players/`), web push (2,000, `features/notifications/`) and the words about the pilot (1,500, `features/record-match/`). These can share a pull request or two
- [ ] Last: turn the long bullets that stay into short ones, and check the size. About 42,000 characters are left by this count, so a little more has to move

## What stays in app/AGENTS.md

- Commands, tests, the content security policy, first download, the pre-commit hook and reuse before you build
- The list of guides
- Layers, breakpoints, spacing, headings, sections, loading, large text, keyboard focus and Back
- Rules that several features follow: breadcrumbs, the two ways to narrow a page, the Demonstration label, reliability, "a match that counts", failure texts, cookies and storage, the PWA shell, the mocks and language
- From an area that moved, each rule that another feature must follow too

## How each move is checked

1. Save the removed text from `app/AGENTS.md`.
2. Split it into sentences. A script looks for each one, word for word, in `app/AGENTS.md` and the new guide.
3. Read each sentence that the script doesn't find beside its new wording, and confirm that nothing in it is lost.
4. Search the repository for links and mentions of the moved part, and for "next item", "below" and "above" in the text that stays.
5. Run `pnpm format:check`, `pnpm lint` and `pnpm build`. Check that the guide isn't in `build/`.

## Decisions

- **`AGENTS.md` with a one-line `CLAUDE.md`, not rules in `.claude/rules/`.** Rules there can name paths, so they could also load for a feature's routes, mocks and tests. But only Claude Code reads them, and `AGENTS.md` is the source of truth in this repository. If agents miss a guide when they work from outside its folder, think about this again.
- **Move and reformat only.** A rule that looks wrong or outdated gets its own issue.
- **A shared rule has one home.** It stays in `app/AGENTS.md`, and the guide says that it is there. Two copies would drift apart.
- **Clubs: what stayed.** Organize, `session.clubs` and how it loads, the club field in a new Event, what a club admin may not do, the nav, the link to the admin page, and the parts that a club's page shares with invites, organizer reports and match rows.
- **Plans keep their wording.** An older plan that names an item on clubs in `app/AGENTS.md` still leads to it, through the Clubs item and the list of guides.
