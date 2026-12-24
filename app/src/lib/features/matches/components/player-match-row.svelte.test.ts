import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match, Player, PlayerCode } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import {
	BEA,
	OREN,
	TAMSIN,
	bea,
	games,
	kit,
	oren,
	deletedPlayer,
	sampleMatch,
	tamsin,
	team,
	viewerMatch,
	voidedMatch
} from '../testing.js';
import { matchTag } from '../format.js';
import PlayerMatchRow from './player-match-row.svelte';

// Made-up players. The sample match: Tamsin and Oren beat Bea and Kit 11-7, 9-11, 11-4.
const CONFIRMED = sampleMatch({ status: 'confirmed' });
// The same match as Tamsin, the signed-in player, gets it.
const OWN = sampleMatch({ status: 'confirmed', viewerSide: 'a', viewerState: 'confirmed' });
const sent = (delta: number) => ({ delta, provisional: false, demonstration: true });

async function renderRow(match: Match, player: PlayerCode | null, props: { href?: string } = {}) {
	const screen = await render(PlayerMatchRow, { match, player, ...props });
	await expect.element(page.getByTestId('feed-row')).toBeVisible();
	return screen;
}

// The text as a browser draws it: runs of white space read as one space.
const text = (testId: string) =>
	page.getByTestId(testId).element().textContent?.replace(/\s+/g, ' ').trim();

// One team block, in reading order: 0 is the first team, 1 the second.
const teamBlock = (index: number) => page.getByTestId('feed-team').nth(index);
const blockText = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const teamNames = (index: number) =>
	blockText(teamBlock(index).getByTestId('feed-names').element());
// The scores as a screen reader hears them: the cells are hidden, and one hidden line reads them.
const teamScores = (index: number) =>
	blockText(
		teamBlock(index).getByTestId('feed-scores').element().querySelector(':scope > .sr-only')!
	);
// The game cells of one team, without the hidden separators between them.
const scoreCells = (index: number) => [
	...teamBlock(index)
		.getByTestId('feed-scores')
		.element()
		.querySelectorAll(':scope > :not(.sr-only)')
];

describe('PlayerMatchRow', () => {
	it("puts the profile player's team first, not the viewer's", async () => {
		// Tamsin is signed in and on team A. The profile is Bea's, on team B.
		await renderRow({ ...CONFIRMED, viewerSide: 'a' }, BEA);
		expect(text('feed-result')).toBe('Lost');
		expect(teamNames(0)).toBe('Bea Marlowe and Kit Ashdown');
		expect(teamScores(0)).toBe('7, 11, 4');
		expect(teamNames(1)).toBe('Tamsin Vale and Oren Quill');
		expect(teamScores(1)).toBe('11, 9, 11');
	});

	it('shows a win for a profile player the viewer did not play with or against', async () => {
		await renderRow({ ...CONFIRMED, viewerSide: null }, OREN);
		expect(text('feed-result')).toBe('Won');
		expect(teamNames(0)).toBe('Tamsin Vale and Oren Quill');
		expect(teamScores(0)).toBe('11, 9, 11');
		expect(teamNames(1)).toBe('Bea Marlowe and Kit Ashdown');
	});

	it('starts with a top line of the format and short date, then the result, and drops the points', async () => {
		await renderRow(CONFIRMED, OREN);
		const top = page.getByTestId('feed-top').element();
		expect(blockText(top)).toBe('Doubles · Sat 14 Nov Won');
		await expect.element(page.getByText('Doubles · Sat 14 Nov', { exact: true })).toBeVisible();
		const subtitle = page.getByText('Doubles · Sat 14 Nov', { exact: true }).element();
		const result = page.getByTestId('feed-result').element();
		expect(subtitle.getBoundingClientRect().left).toBeLessThan(result.getBoundingClientRect().left);
		expect(page.getByTestId('feed-row').element().textContent).not.toMatch(/points?\b/);
	});

	it('puts each player of a team on their own line', async () => {
		await renderRow(CONFIRMED, OREN);
		const lines = [...teamBlock(0).getByTestId('feed-names').element().children].filter(
			(child) => !child.classList.contains('sr-only')
		);
		expect(lines.map((line) => line.textContent?.trim())).toEqual(['Tamsin Vale', 'Oren Quill']);
		const [one, two] = lines.map((line) => line.getBoundingClientRect());
		expect(two.top).toBeGreaterThanOrEqual(one.bottom - 1);
	});

	it('draws a dashed net between the two teams, hidden from screen readers', async () => {
		await renderRow(CONFIRMED, OREN);
		const net = page.getByTestId('feed-net').element() as HTMLElement;
		expect(net.getAttribute('aria-hidden')).toBe('true');
		expect(getComputedStyle(net).borderTopStyle).toBe('dashed');
		const first = teamBlock(0).element().getBoundingClientRect();
		const second = teamBlock(1).element().getBoundingClientRect();
		const line = net.getBoundingClientRect();
		expect(line.top).toBeGreaterThanOrEqual(first.bottom - 1);
		expect(line.bottom).toBeLessThanOrEqual(second.top + 1);
	});

	it("lines up each game's scores in one column for both teams, in tabular figures", async () => {
		await renderRow(
			sampleMatch({
				status: 'confirmed',
				bestOf: 5,
				games: games([11, 9], [1, 11], [15, 13], [8, 11], [11, 2])
			}),
			OREN
		);
		const first = scoreCells(0);
		const second = scoreCells(1);
		expect(first).toHaveLength(5);
		expect(second).toHaveLength(5);
		first.forEach((cell, index) => {
			expect(cell.getBoundingClientRect().left).toBe(second[index].getBoundingClientRect().left);
			expect(cell.getBoundingClientRect().right).toBe(second[index].getBoundingClientRect().right);
			expect(getComputedStyle(cell).fontVariantNumeric).toBe('tabular-nums');
		});
		// The scores sit at the right of the names.
		const names = teamBlock(0).getByTestId('feed-names').element().getBoundingClientRect();
		expect(first[0].getBoundingClientRect().left).toBeGreaterThanOrEqual(names.right);
	});

	it('bolds the winning team and mutes the other only when the row shows a result', async () => {
		const first = await renderRow(CONFIRMED, BEA);
		await expect.element(teamBlock(0)).toHaveAttribute('data-won', 'false');
		await expect.element(teamBlock(1)).toHaveAttribute('data-won', 'true');
		const weight = (index: number, testId: string) =>
			Number(getComputedStyle(teamBlock(index).getByTestId(testId).element()).fontWeight);
		expect(weight(1, 'feed-names')).toBeGreaterThanOrEqual(600);
		expect(weight(1, 'feed-scores')).toBeGreaterThanOrEqual(600);
		expect(weight(0, 'feed-names')).toBeLessThan(600);
		expect(weight(0, 'feed-scores')).toBeLessThan(600);
		await first.unmount();
		// No player: no result, and no team bold or muted.
		await renderRow(CONFIRMED, null);
		for (const index of [0, 1]) {
			expect(teamBlock(index).element().hasAttribute('data-won')).toBe(false);
			expect(weight(index, 'feed-names')).toBeLessThan(600);
		}
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
	});

	it('shows no winner by weight when the match has no winner', async () => {
		await renderRow(sampleMatch({ status: 'confirmed', games: [] }), OREN);
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
		expect(teamBlock(0).element().hasAttribute('data-won')).toBe(false);
		expect(teamBlock(1).element().hasAttribute('data-won')).toBe(false);
	});

	it('reads the format and date, the result, then each team with its scores', async () => {
		await renderRow(CONFIRMED, BEA, { href: `/matches/${CONFIRMED.code}` });
		await expect
			.element(page.getByRole('link'))
			.toHaveAccessibleName(
				/^Doubles · Sat 14 Nov Lost Bea Marlowe and Kit Ashdown 7, 11, 4 Tamsin Vale and Oren Quill 11, 9, 11/
			);
	});

	it('crosses out the scores of a voided match', async () => {
		await renderRow(sampleMatch({ status: 'voided' }), OREN);
		for (const index of [0, 1]) {
			const scores = teamBlock(index).getByTestId('feed-scores').element();
			expect(getComputedStyle(scores).textDecorationLine).toBe('line-through');
		}
	});

	it('shows the players as plain text, with no link on a public profile', async () => {
		await renderRow(CONFIRMED, TAMSIN);
		expect(page.getByRole('link').elements()).toHaveLength(0);
		expect(teamNames(0)).toBe('Tamsin Vale and Oren Quill');
		expect(page.getByTestId('feed-row').element().tagName).toBe('ARTICLE');
	});

	it('shows one player a team in singles, and leaves a hidden player as plain text', async () => {
		const singles = sampleMatch({
			status: 'confirmed',
			format: 'singles',
			bestOf: 1,
			teamA: team('a', tamsin),
			teamB: team('b', deletedPlayer),
			games: games([11, 5])
		});
		await renderRow(singles, TAMSIN);
		expect(teamNames(0)).toBe('Tamsin Vale');
		expect(teamNames(1)).toBe('Deleted player');
		expect(teamScores(0)).toBe('11');
		expect(teamScores(1)).toBe('5');
		expect(page.getByRole('link').elements()).toHaveLength(0);
		expect(text('feed-result')).toBe('Won');
	});

	it('names the event with a map pin, and nothing without one', async () => {
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		const club = { code: 'C-TEST-0001', name: 'Larkspur Courts' };
		const first = await renderRow({ ...CONFIRMED, club, event }, OREN);
		expect(text('feed-event')).toBe('Autumn Ladder');
		expect(page.getByTestId('feed-event').element().querySelector('svg')).not.toBeNull();
		await first.unmount();
		await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('feed-event')).not.toBeInTheDocument();
	});

	it("shows the rating change as sent, on the player's own matches and on a profile", async () => {
		const gain = { ...OWN, ratingChange: sent(0.04) };
		const first = await renderRow(gain, TAMSIN, { href: `/matches/${OWN.code}` });
		expect(text('feed-rating')).toBe('Rating +0.04');
		await expect.element(page.getByTestId('feed-rating')).toHaveClass(/text-success/);
		await first.unmount();
		// Bea's profile, read by Tamsin, who played against her: the number is Bea's.
		await renderRow({ ...OWN, ratingChange: sent(-0.03) }, BEA);
		expect(text('feed-rating')).toBe('Rating \u22120.03');
		await expect.element(page.getByTestId('feed-rating')).toHaveClass(/text-danger/);
	});

	it("never shows one on an organizer's row, also for a match the member played in", async () => {
		await render(PlayerMatchRow, {
			match: { ...OWN, ratingChange: sent(0.04) },
			player: null,
			organizer: true
		});
		await expect.element(page.getByTestId('feed-row')).toBeVisible();
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
	});

	for (const [label, overrides, words] of [
		['a change of 0', { ratingChange: sent(0) }, 'No rating change'],
		['a change under 0.01', { ratingChange: sent(-0.004) }, 'Rating change under 0.01'],
		['a confirmed match with none', { ratingChange: null }, 'Rating change not available'],
		['a pending match', { status: 'pending', ratingChange: null }, 'Not rated'],
		['a disputed match', { status: 'disputed', ratingChange: null }, 'Not rated'],
		['a voided match', { status: 'voided', ratingChange: null }, 'Not rated']
	] as const) {
		it(`says "${words}" on ${label}, with no color`, async () => {
			// Her own row, then Oren's on his profile, for a viewer who did not play.
			for (const [match, player, props] of [
				[{ ...OWN, ...overrides }, TAMSIN, { href: `/matches/${OWN.code}` }],
				[{ ...CONFIRMED, ...overrides }, OREN, {}]
			] as const) {
				const screen = await renderRow(match, player, props);
				expect(text('feed-rating')).toBe(words);
				await expect
					.element(page.getByTestId('feed-rating'))
					.not.toHaveClass(/text-(success|danger)/);
				await screen.unmount();
			}
		});
	}

	it('says nothing when the change was not sent, or the player is in neither team', async () => {
		const own = await renderRow(OWN, TAMSIN, { href: `/matches/${OWN.code}` });
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
		await own.unmount();
		const theirs = await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
		await theirs.unmount();
		const without = { teamA: team('a', bea), teamB: team('b', kit), ratingChange: sent(0.04) };
		await renderRow({ ...OWN, ...without }, TAMSIN);
		await expect.element(page.getByTestId('feed-rating')).not.toBeInTheDocument();
	});

	it('shows the event and the rating change together', async () => {
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		await renderRow(
			{
				...OWN,
				event,
				ratingChange: sent(0.04)
			},
			TAMSIN
		);
		expect(text('feed-event')).toBe('Autumn Ladder');
		expect(text('feed-rating')).toBe('Rating +0.04');
	});

	it('keeps the tags one row step (8px) below the second team', async () => {
		// An organizer's row, which has no rating line between the two.
		await render(PlayerMatchRow, {
			match: sampleMatch({ status: 'disputed' }),
			player: null,
			organizer: true
		});
		await expect.element(page.getByTestId('feed-row')).toBeVisible();
		const tags = page.getByTestId('match-tags').element().getBoundingClientRect();
		const second = teamBlock(1).element().getBoundingClientRect();
		expect(Math.round(tags.top - second.bottom)).toBe(8);
	});

	it('tags a match that is not confirmed, and none that is', async () => {
		const first = await renderRow(CONFIRMED, OREN);
		await expect.element(page.getByTestId('match-tags')).not.toBeInTheDocument();
		await first.unmount();
		await renderRow(sampleMatch({ status: 'disputed' }), OREN);
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent('Disputed');
	});

	// The player's own rows (with `href`, as on Home) say what Matches and the match page say.
	const OWN_STATES: [string, Match, string][] = [
		['a match to confirm', viewerMatch({ b: true }), 'Needs your confirmation'],
		[
			'a confirmed report to confirm',
			viewerMatch({ b: true }, { status: 'confirmed', viewerState: 'needs-you' }),
			'Needs your confirmation'
		],
		[
			'a held match to vouch for',
			viewerMatch({ a: true, b: true }, { status: 'confirmed', viewerState: 'needs-you' }),
			'Needs your vouch'
		],
		[
			'a match the other team has to confirm',
			viewerMatch({ a: true }),
			'Waiting for the other team'
		],
		[
			'a held match',
			viewerMatch({ a: true, b: true }, { status: 'confirmed', viewerState: 'on-hold' }),
			'On hold'
		],
		['a disputed match', viewerMatch({}, { status: 'disputed' }), 'Disputed'],
		['a voided match', voidedMatch(), 'Voided']
	];

	it.each(OWN_STATES)("tags the player's own row of %s", async (_name, match, label) => {
		await renderRow(match, TAMSIN, { href: `/matches/${match.code}` });
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent(label);
		// The one tag that Matches and the match page show.
		expect(matchTag(match).label).toBe(label);
		await expect.element(page.getByRole('link')).toHaveAccessibleName(new RegExp(label));
	});

	it("tags none on the player's own confirmed match that asks nothing", async () => {
		const match = viewerMatch({ a: true, b: true }, { status: 'confirmed' });
		await renderRow(match, TAMSIN, { href: `/matches/${match.code}` });
		await expect.element(page.getByTestId('match-tags')).not.toBeInTheDocument();
	});

	it("keeps the status tag, or none, on a row that isn't the player's own", async () => {
		// With no `href`: another player's profile and the own-profile preview.
		const toConfirm = await renderRow(viewerMatch({ b: true }), TAMSIN);
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent('Pending');
		await toConfirm.unmount();
		await renderRow(
			viewerMatch({ a: true, b: true }, { status: 'confirmed', viewerState: 'on-hold' }),
			TAMSIN
		);
		await expect.element(page.getByTestId('match-tags')).not.toBeInTheDocument();
	});

	it("keeps the match's status on an organizer's row, also for one who played", async () => {
		const match = viewerMatch({ b: true });
		const screen = await render(PlayerMatchRow, {
			match,
			player: null,
			organizer: true,
			href: `/organizer/events/E-TEST-0001/matches/${match.code}`
		});
		await expect.element(page.getByTestId('match-tags')).toHaveTextContent('Pending');
		await screen.unmount();
	});

	it('lists both teams with no result when the player is in neither', async () => {
		await renderRow(
			sampleMatch({ status: 'confirmed', teamA: team('a', bea), teamB: team('b', kit, oren) }),
			TAMSIN
		);
		expect(teamNames(0)).toBe('Bea Marlowe');
		expect(teamNames(1)).toBe('Kit Ashdown and Oren Quill');
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
		expect(teamBlock(0).element().hasAttribute('data-won')).toBe(false);
	});

	it('is not a link to the match page without an href', async () => {
		await renderRow(CONFIRMED, OREN);
		const hrefs = (page.getByRole('link').elements() as HTMLAnchorElement[]).map((a) =>
			a.getAttribute('href')
		);
		expect(hrefs.some((href) => href?.startsWith('/matches/'))).toBe(false);
	});

	it('makes the whole row the link to the match page with an href, names still plain', async () => {
		const href = `/matches/${CONFIRMED.code}`;
		await renderRow(CONFIRMED, TAMSIN, { href });
		const links = page.getByRole('link').elements() as HTMLAnchorElement[];
		expect(links).toHaveLength(1);
		const row = page.getByTestId('feed-row');
		expect(row.element()).toBe(links[0]);
		await expect.element(row).toHaveAttribute('href', href);
		const inside = links[0].textContent?.replace(/\s+/g, ' ');
		for (const part of [
			'Oren Quill',
			'Bea Marlowe',
			'Kit Ashdown',
			'Doubles · Sat 14 Nov',
			'Won'
		]) {
			expect(inside).toContain(part);
		}
		expect(teamNames(0)).toBe('Tamsin Vale and Oren Quill');
	});

	it('fits long names and five games in a 320px column', async () => {
		await page.viewport(320, 800);
		const long = (one: Player) => ({ ...one, displayName: `${one.displayName}${'W'.repeat(80)}` });
		const wide = sampleMatch({
			status: 'confirmed',
			viewerSide: 'a',
			bestOf: 5,
			teamA: team('a', tamsin, long(oren)),
			teamB: team('b', long(bea), long(kit)),
			games: games([11, 9], [9, 11], [12, 10], [10, 12], [13, 11]),
			event: { code: 'E-TEST-0001', name: 'X'.repeat(120), organizer: 'O-TEST-0001' },
			ratingChange: { delta: -0.03, provisional: false, demonstration: true }
		});
		const screen = await renderRow(wide, TAMSIN);
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});
});

describe('PlayerMatchRow on a match an app sent', () => {
	const sentBy = (name: string): Match => ({ ...OWN, sentByApp: { name } });

	it('says which app sent it, with no map pin', async () => {
		await renderRow(sentBy('Marigold Match Desk'), OREN);
		expect(text('feed-app')).toBe('Sent by Marigold Match Desk');
		expect(page.getByTestId('feed-app').element().querySelector('svg')).toBeNull();
		await expect.element(page.getByTestId('feed-event')).not.toBeInTheDocument();
	});

	it('says Sent by an app when the name is empty or blank', async () => {
		for (const name of ['', '   ']) {
			const screen = await renderRow(sentBy(name), OREN);
			expect(text('feed-app')).toBe('Sent by an app');
			await screen.unmount();
		}
	});

	it("names no app on the organizer's own list", async () => {
		await render(PlayerMatchRow, { match: sentBy('Marigold'), player: null, organizer: true });
		await expect.element(page.getByTestId('feed-row')).toBeVisible();
		await expect.element(page.getByTestId('feed-app')).not.toBeInTheDocument();
	});

	it("shows no result, no winner by weight and no Event on the organizer's list", async () => {
		const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };
		await render(PlayerMatchRow, {
			match: { ...CONFIRMED, event },
			player: null,
			organizer: true
		});
		await expect.element(page.getByTestId('feed-row')).toBeVisible();
		await expect.element(page.getByTestId('feed-result')).not.toBeInTheDocument();
		await expect.element(page.getByTestId('feed-event')).not.toBeInTheDocument();
		expect(teamNames(0)).toBe('Tamsin Vale and Oren Quill');
		expect(teamBlock(0).element().hasAttribute('data-won')).toBe(false);
		expect(teamBlock(1).element().hasAttribute('data-won')).toBe(false);
	});

	for (const [label, name] of [
		['many words', 'Northfenwickshire and Oxley Meadows Match Desk '.repeat(8).trim()],
		['one long word', 'Northfenwickshireandoxleymeadows'.repeat(10)]
	] as const) {
		for (const props of [{}, { href: '/matches/x' }]) {
			it(`cuts a name of ${label} short on one line, ${props.href ? 'in a link' : 'on a profile'}`, async () => {
				await page.viewport(320, 740);
				const ratingChange = sent(0.04);
				// The page's own width with a short name. The row's hover area reaches past its edge.
				const short = await renderRow({ ...sentBy('Marigold'), ratingChange }, OREN, props);
				const width = document.documentElement.scrollWidth;
				await short.unmount();
				await renderRow({ ...sentBy(name), ratingChange }, OREN, props);
				const line = page.getByTestId('feed-app').element() as HTMLElement;
				expect(line.scrollWidth).toBeGreaterThan(line.clientWidth);
				expect(line.getBoundingClientRect().height).toBeLessThan(30);
				expect(document.documentElement.scrollWidth).toBe(width);
				// The rating change stays whole next to it.
				const rating = page.getByTestId('feed-rating').element().getBoundingClientRect();
				expect(rating.right).toBeLessThanOrEqual(320);
				expect(text('feed-rating')).toBe('Rating +0.04');
			});
		}
	}
});

describe('PlayerMatchRow with the longer rating texts at 320px', () => {
	const WORDS = [
		['No rating change', { ratingChange: sent(0) }],
		['Rating change under 0.01', { ratingChange: sent(0.004) }],
		['Rating change not available', { ratingChange: null }],
		['Not rated', { status: 'voided', ratingChange: null }]
	] as const;
	const LONG = 'Northfenwickshire and Oxley Meadows Autumn Doubles Ladder';
	const SOURCES = [
		['Event', 'feed-event', { event: { code: 'E-TEST-0001', name: LONG, organizer: 'O-TEST' } }],
		['app', 'feed-app', { sentByApp: { name: LONG } }]
	] as const;
	const box = (testId: string) => page.getByTestId(testId).element().getBoundingClientRect();

	for (const [words, change] of WORDS) {
		for (const [source, testId, from] of SOURCES) {
			for (const [where, props] of [
				['your own', { href: '/matches/x' }],
				["a profile's", {}]
			] as const)
				it(`puts "${words}" under a long ${source} name on ${where} row, which keeps the row's width`, async () => {
					await page.viewport(320, 740);
					await renderRow({ ...OWN, ...change, ...from }, TAMSIN, props);
					expect(text('feed-rating')).toBe(words);
					const name = box(testId);
					const rating = box('feed-rating');
					expect(rating.top).toBeGreaterThanOrEqual(name.bottom);
					expect(name.width).toBeGreaterThan(box('feed-top').width - 30);
					expect(rating.right).toBeLessThanOrEqual(320);
					// The words are on one line, and so is an app's name, cut short.
					expect(rating.height).toBeLessThan(30);
					if (source === 'app') expect(name.height).toBeLessThan(30);
				});
		}
	}

	it('keeps the words beside a short Event name', async () => {
		await page.viewport(320, 740);
		const event = { code: 'E-TEST-0001', name: 'Ladder', organizer: 'O-TEST-0001' };
		await renderRow({ ...OWN, event, ratingChange: sent(0) }, TAMSIN);
		expect(box('feed-rating').top).toBeLessThan(box('feed-event').bottom);
		expect(box('feed-rating').right).toBeCloseTo(box('feed-top').right, 0);
	});
});
