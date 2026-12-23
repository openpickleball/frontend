import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import EvenTeamsForm from './even-teams.svelte';
import { fetchEvenTeams } from './even-teams.js';
import type { ChanceAnswerable, ChancePlayer, ChanceQuestion, MatchChance } from './services.js';

// Every state of Find even teams. Made-up players, ratings and chances.

const code = (random: string) => buildCode('player', random) as PlayerCode;
const ME = code('4RWN8TQ');
const ADA = code('9HJD3XK');
const BO = code('M2CF7YP');
const CLEO = code('T6BZ0NQ');
const DEV = code('5XEGK8M');
const NAMES: Record<string, string> = {
	[ADA]: 'Ada Finch',
	[BO]: 'Bo Reed',
	[CLEO]: 'Cleo Marsh',
	[DEV]: 'Dev Lark'
};

const lookup = async (wanted: PlayerCode): Promise<SearchResult> => ({
	ok: true,
	items: [{ code: wanted, name: NAMES[wanted] }]
});

function answerTo(
	{ format, team, opponents }: ChanceQuestion,
	winPercent: number,
	{ unrated = [], bo = 3.41 }: { unrated?: string[]; bo?: number } = {}
): MatchChance {
	const player = (side: ChancePlayer['side']) => (one: string) => ({
		code: one,
		side,
		rating: unrated.includes(one)
			? null
			: ({ value: one === BO ? bo : 3.62, reliabilityLevel: 'building' } as const)
	});
	return {
		format,
		gameTarget: 11,
		winBy: 2,
		bestOf: 1,
		winPercent: unrated.length > 0 ? null : winPercent,
		players: [...team.map(player('team')), ...opponents.map(player('opponents'))],
		unrated,
		demonstration: true
	};
}

const refusal = (status: number) =>
	new AppError({
		kind: status === 404 ? 'not_found' : status === 429 ? 'throttled' : 'server',
		status,
		code: 'x',
		message: 'The shared words.',
		fields: {},
		...(status === 429 ? { retryAfter: 20 } : {})
	});

type Reply = number | AppError | ((question: ChanceQuestion) => MatchChance);
/** What each partner's question gets. */
type Replies = Record<string, Reply>;
const FULL: Replies = { [ADA]: 40, [BO]: 35, [CLEO]: 48 };

async function open(
	replies: Replies | ((question: ChanceQuestion) => Promise<MatchChance>) = FULL,
	available: () => Promise<ChanceAnswerable> = async () => 'on'
) {
	const by = { ...(typeof replies === 'function' ? {} : replies) };
	const ask = vi.fn(async (question: ChanceQuestion) => {
		if (typeof replies === 'function') return replies(question);
		const reply = by[question.team[1]];
		if (reply instanceof AppError) throw reply;
		return typeof reply === 'function' ? reply(question) : answerTo(question, reply);
	});
	await render(EvenTeamsForm, {
		own: ME,
		name: 'Tamsin Vale',
		lookup,
		deps: { fetch: (question) => fetchEvenTeams(question, ask), available }
	});
	return { ask, by };
}

const button = () => page.getByRole('button', { name: 'Find even teams' });
const SECOND = 'Second player: name or OPEN Code';
const THIRD = 'Third player: name or OPEN Code';
const FOURTH = 'Fourth player: name or OPEN Code';

async function add(label: string, wanted: string) {
	await page.getByLabelText(label).fill(wanted);
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByRole('button', { name: `Remove ${NAMES[wanted]}` })).toBeVisible();
}
async function press() {
	await add(SECOND, ADA);
	await add(THIRD, BO);
	await add(FOURTH, CLEO);
	await button().click();
}

const answer = () => page.getByRole('region', { name: 'Three ways to split' });
const alert = () => page.getByRole('alert');
const badge = () => page.getByRole('button', { name: 'Demonstration, what this means' });
const status = () => page.getByTestId('teams-status');
const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
const rows = (list: string) =>
	page.getByRole('list', { name: list, exact: true }).getByRole('listitem').elements().map(text);
const headings = () => answer().getByRole('heading', { level: 3 }).elements().map(text);

const ROW = {
	ada: (chance: string) => `You and Ada Finch against Bo Reed and Cleo Marsh ${chance}`,
	bo: (chance: string) => `You and Bo Reed against Ada Finch and Cleo Marsh ${chance}`,
	cleo: (chance: string) => `You and Cleo Marsh against Ada Finch and Bo Reed ${chance}`
};
const CLOSER = 'The closer to 50%, the more even the teams.';
const CANT_SAY = "So we can't say which teams are the most even.";

afterEach(() => cleanup());

describe('the form', () => {
	it('starts with you and three empty boxes, and asks nothing', async () => {
		const { ask } = await open();
		await expect.element(page.getByRole('group', { name: "Who's playing?" })).toBeVisible();
		await expect
			.element(
				page.getByText(
					"Pick the three other players. You'll see the three ways to split into two teams, with the most even first."
				)
			)
			.toBeVisible();
		for (const label of [SECOND, THIRD, FOURTH]) {
			await expect.element(page.getByLabelText(label)).toBeVisible();
		}
		expect(page.getByText('Your team', { exact: true }).elements()).toHaveLength(0);
		expect(badge().elements()).toHaveLength(0);
		expect(ask).not.toHaveBeenCalled();
	});

	it('says who to pick on a press, asks nothing, and goes to the first empty box', async () => {
		const { ask } = await open();
		await expect.element(button()).toBeVisible();
		await add(SECOND, ADA);
		await button().click();
		for (const missing of ['Pick the third player.', 'Pick the fourth player.']) {
			await expect.element(page.getByText(missing)).toBeVisible();
		}
		expect(page.getByText('Pick the second player.').elements()).toHaveLength(0);
		await expect.element(page.getByLabelText(THIRD)).toHaveFocus();
		expect(ask).not.toHaveBeenCalled();
	});
});

describe('the answer', () => {
	it('lists the three ways from most to least even, with each chance as sent', async () => {
		const { ask } = await open();
		await press();
		await expect.element(answer()).toBeVisible();
		expect(ask).toHaveBeenCalledTimes(3);
		expect(headings()).toEqual(['Most even', 'Next', 'Least even', 'The four players']);
		expect(rows('Most even')).toEqual([ROW.cleo('48%')]);
		expect(rows('Next')).toEqual([ROW.ada('40%')]);
		expect(rows('Least even')).toEqual([ROW.bo('35%')]);
		for (const line of [
			`Each percentage is your team's estimated chance to win. ${CLOSER}`,
			'For one game to 11, win by 2, with side-out scoring.',
			'This is an estimate from demonstration ratings, not a promise. It can change when ratings do.'
		]) {
			expect(text(answer().element())).toContain(line);
		}
		// The other team's chance is never worked out.
		for (const other of ['52%', '60%', '65%']) {
			expect(text(answer().element())).not.toContain(other);
		}
		expect(badge().elements()).toHaveLength(1);
		const players = rows('The four players');
		expect(players).toHaveLength(4);
		expect(players[0]).toMatch(/Tamsin Vale ,\s?You 3\.62 Building/);
		expect(players[2]).toMatch(/Bo Reed 3\.41 Building/);
	});

	it('is announced, and focus stays on the button', async () => {
		await open();
		await press();
		await expect
			.element(status())
			.toMatchTextContent(
				'The most even teams are you and Cleo Marsh against Ada Finch and Bo Reed. Your team has an estimated 48% chance to win.'
			);
		await expect.element(button()).toHaveFocus();
	});

	it('shows two chances as far from 50 as equal', async () => {
		await open({ [ADA]: 44, [BO]: 37, [CLEO]: 56 });
		await press();
		await expect.element(answer()).toBeVisible();
		expect(headings()).toEqual(['Most even', 'Least even', 'The four players']);
		expect(rows('Most even')).toEqual([ROW.ada('44%'), ROW.cleo('56%')]);
		await expect
			.element(answer())
			.toMatchTextContent('These two are equally even, after rounding to a whole percent.');
	});

	it('shows three equal chances with none called the most even', async () => {
		await open({ [ADA]: 50, [BO]: 50, [CLEO]: 50 });
		await press();
		await expect.element(answer()).toBeVisible();
		expect(headings()).toEqual(['All equally even', 'The four players']);
		expect(rows('All equally even')).toHaveLength(3);
		await expect.element(answer()).not.toMatchTextContent('Most even');
	});

	it('names a player with no rating, and shows no chance', async () => {
		const none = (question: ChanceQuestion) => answerTo(question, 0, { unrated: [BO] });
		await open({ [ADA]: none, [BO]: none, [CLEO]: none });
		await press();
		const sparse = page.getByRole('region', { name: 'No estimate yet' });
		const why = 'Bo Reed has no Doubles rating yet. An estimate needs a rating for every player.';
		await expect.element(sparse).toMatchTextContent(why);
		await expect.element(status()).toMatchTextContent(why);
		await expect.element(sparse).not.toMatchTextContent('%');
		expect(sparse.getByText('No Doubles rating yet', { exact: true }).elements()).toHaveLength(1);
		expect(badge().elements()).toHaveLength(1);
	});

	it('goes when a player changes, a late one too', async () => {
		const finish: (() => void)[] = [];
		await open(
			(question) => new Promise((resolve) => finish.push(() => resolve(answerTo(question, 48))))
		);
		await press();
		await expect.element(page.getByText('Working out the estimate…')).toBeVisible();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'true');
		// A second press while it waits asks nothing.
		(button().element() as HTMLButtonElement).click();
		expect(finish).toHaveLength(3);
		await page.getByRole('button', { name: 'Remove Cleo Marsh' }).click();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'false');
		await add(FOURTH, DEV);
		finish.forEach((one) => one());
		await button().click();
		await expect.poll(() => finish.length).toBe(6);
		expect(answer().elements()).toHaveLength(0);
		finish.forEach((one) => one());
		await expect.element(answer()).toMatchTextContent('Dev Lark');
		await page.getByRole('button', { name: 'Remove Dev Lark' }).click();
		await expect.element(answer()).not.toBeInTheDocument();
		await expect.element(status()).toBeEmptyDOMElement();
	});
});

describe('when requests fail', () => {
	it('after one failure, shows the others as picked and calls none the most even', async () => {
		const { ask, by } = await open({ ...FULL, [BO]: refusal(500) });
		await press();
		await expect
			.element(alert())
			.toMatchTextContent(`We couldn't get all three estimates. ${CANT_SAY}`);
		expect(headings()).toEqual(['The four players']);
		expect(rows('Three ways to split')).toEqual([
			ROW.ada('40%'),
			ROW.bo('No estimate'),
			ROW.cleo('48%')
		]);
		await expect.element(answer()).not.toMatchTextContent(CLOSER);
		// The alert says itself, so the status stays silent.
		expect(text(status().element())).toBe('');
		expect(badge().elements()).toHaveLength(1);

		// Try again asks for all three, and focus is not lost with its button.
		by[BO] = 35;
		await alert().getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByRole('heading', { name: 'Most even' })).toBeVisible();
		expect(ask).toHaveBeenCalledTimes(6);
		await expect.element(button()).toHaveFocus();
		expect(alert().elements()).toHaveLength(0);
	});

	it('names the wait after a 429', async () => {
		await open({ ...FULL, [ADA]: refusal(500), [BO]: refusal(429) });
		await press();
		await expect.element(alert()).toMatchTextContent(`${CANT_SAY} Try again in 20 seconds.`);
	});

	it('shows no chance when a rating changed between the answers, and blames no request', async () => {
		const later = (question: ChanceQuestion) => answerTo(question, 48, { bo: 3.44 });
		await open({ ...FULL, [CLEO]: later });
		await press();
		await expect
			.element(alert())
			.toMatchTextContent(`A player's rating changed while we worked this out. ${CANT_SAY}`);
		await expect.element(alert()).not.toMatchTextContent("couldn't get");
		expect(answer().elements()).toHaveLength(0);
		expect(badge().elements()).toHaveLength(0);
		expect(document.body.textContent).not.toMatch(/\d%/);
		await expect.element(alert().getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	it('after one 404, shows nothing of the others and does not say who', async () => {
		await open({ ...FULL, [BO]: refusal(404) });
		await press();
		await expect
			.element(alert())
			.toMatchTextContent(
				"We can't estimate this match. One of the players can't be found, or their account isn't active. Check who you picked."
			);
		expect(answer().elements()).toHaveLength(0);
	});

	it('after one 503, says to try later', async () => {
		await open({ ...FULL, [BO]: refusal(503) });
		await press();
		await expect
			.element(alert())
			.toMatchTextContent("Estimates aren't available right now. Try again later.");
		expect(answer().elements()).toHaveLength(0);
	});
});

describe('with estimates off', () => {
	it('says so, with no form', async () => {
		await open(FULL, async () => 'off');
		await expect.element(page.getByText("Estimates aren't available yet.")).toBeVisible();
		expect(button().elements()).toHaveLength(0);
	});

	it('moves focus to the notice when a press finds them turned off', async () => {
		let answers: ChanceAnswerable = 'on';
		await open(
			() => {
				answers = 'off';
				return Promise.reject(refusal(404));
			},
			async () => answers
		);
		await press();
		await expect.element(page.getByText("Estimates aren't available yet.")).toHaveFocus();
		expect(alert().elements()).toHaveLength(0);
	});
});
