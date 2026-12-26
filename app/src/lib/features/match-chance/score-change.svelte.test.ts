import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import MatchChanceForm from './match-chance.svelte';
import type { ScoreChange, ScoreQuestion } from './score-change.js';
import type { ChanceAnswerable, ChanceQuestion, MatchChance } from './services.js';

// Try a score on Check your chance (frontend#806), state by state. Made-up players and changes.

const code = (random: string) => buildCode('player', random) as PlayerCode;
const ME = code('4RWN8TQ');
const ADA = code('9HJD3XK');
const BO = code('M2CF7YP');
const NAMES: Record<string, string> = { [ADA]: 'Ada Finch', [BO]: 'Bo Reed' };

const lookup = async (wanted: PlayerCode): Promise<SearchResult> => ({
	ok: true,
	items: [{ code: wanted, name: NAMES[wanted] }]
});

const chanceOf = (percent: number | null) => async (question: ChanceQuestion) =>
	({
		format: question.format,
		gameTarget: 11,
		winBy: 2,
		bestOf: 1,
		winPercent: percent,
		players: [],
		unrated: percent === null ? [BO] : [],
		demonstration: true
	}) satisfies MatchChance;

/** The answer to a question, with the made-up change it is given. */
const answerWith =
	(more: Partial<ScoreChange> = {}) =>
	async (question: ScoreQuestion): Promise<ScoreChange> => ({
		format: question.format,
		kind: question.kind,
		gameTarget: question.gameTarget,
		winBy: question.winBy,
		bestOf: question.bestOf,
		games: question.games,
		outcome: 'estimated',
		change: 0.0213,
		explanation: null,
		unrated: [],
		demonstration: true,
		...more
	});

const refusal = (
	status: number | null,
	more: { retryAfter?: number; fields?: Record<string, string[]> } = {}
) =>
	new AppError({
		kind:
			status === null
				? 'network'
				: ((
						{ 404: 'not_found', 422: 'validation', 429: 'throttled' } as Record<
							number,
							'not_found' | 'validation' | 'throttled'
						>
					)[status] ?? 'server'),
		status,
		code: 'x',
		message: 'The shared words.',
		fields: {},
		...more
	});

type Setup = {
	percent?: number | null;
	fetch?: (question: ScoreQuestion) => Promise<ScoreChange>;
	available?: (own: string, options?: { fresh?: boolean }) => Promise<ChanceAnswerable>;
	chance?: (question: ChanceQuestion) => Promise<MatchChance>;
};

const OPPONENT = 'Your opponent: name or OPEN Code';
const chanceButton = () => page.getByRole('button', { name: 'Check your chance' });
const button = () => page.getByRole('button', { name: 'See the change' });
const form = () => page.getByRole('group', { name: 'Try a score' });
const answer = () => page.getByRole('region', { name: 'Your estimated change' });
const kind = () => page.getByLabelText('Kind of match');
const mine = (game = 1) => page.getByLabelText(`Game ${game}, your team's points`);
const theirs = (game = 1) => page.getByLabelText(`Game ${game}, opponents' points`);
const alerts = () => page.getByRole('alert');

async function pick(label: string, wanted: string) {
	await page.getByLabelText(label).fill(wanted);
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByRole('button', { name: `Remove ${NAMES[wanted]}` })).toBeVisible();
}

/** The page in singles, with nothing picked. */
async function start({
	percent = 62,
	fetch = answerWith(),
	available = async () => 'on',
	chance = chanceOf(percent)
}: Setup = {}) {
	const asked = vi.fn(fetch);
	const checked = vi.fn(available);
	const props = {
		own: ME,
		name: 'Tamsin Vale',
		format: 'singles' as 'singles' | 'doubles',
		lookup,
		deps: { fetch: chance, available: async () => 'on' as const },
		score: { fetch: asked, available: checked }
	};
	const screen = await render(MatchChanceForm, props);
	return { ...screen, props, asked, checked };
}

/** The same with the chance on the page. */
async function open(setup: Setup = {}) {
	const screen = await start(setup);
	await pick(OPPONENT, ADA);
	await chanceButton().click();
	await expect.element(page.getByRole('region', { name: /estimate/ })).toBeVisible();
	return screen;
}

/** A finished league match, 11-7. */
async function fillIn() {
	await kind().selectOptions('League');
	await mine().fill('11');
	await theirs().fill('7');
}

afterEach(() => cleanup());

describe('when it shows', () => {
	it('comes with the percentage, and asks nothing about a score before a press', async () => {
		const { asked, checked } = await start();
		await pick(OPPONENT, ADA);
		expect(checked).not.toHaveBeenCalled();
		expect(form().elements()).toHaveLength(0);
		await chanceButton().click();
		await expect.element(form()).toBeVisible();
		await expect
			.element(form())
			.toMatchTextContent(
				'Enter a final score to see an estimate of how it would change your Singles rating.'
			);
		await expect.element(kind()).toHaveValue('');
		await expect.element(page.getByRole('radio', { name: '11' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: '2', exact: true })).toBeChecked();
		await fillIn();
		expect(checked).toHaveBeenCalledOnce();
		expect(asked).not.toHaveBeenCalled();
	});

	it('is not there while the chance is worked out, after it fails, or with no percentage', async () => {
		let finish: (chance: MatchChance | Error) => void = () => {};
		const { checked } = await start({
			chance: () =>
				new Promise((resolve, reject) => {
					finish = (one) => (one instanceof Error ? reject(one) : resolve(one));
				})
		});
		await pick(OPPONENT, ADA);
		await chanceButton().click();
		await expect.element(page.getByText('Working out the estimate…')).toBeVisible();
		expect(form().elements()).toHaveLength(0);
		finish(refusal(503));
		await expect.element(alerts()).toBeVisible();
		expect(form().elements()).toHaveLength(0);
		await chanceButton().click();
		await expect.element(page.getByText('Working out the estimate…')).toBeVisible();
		finish(await chanceOf(null)({ format: 'singles', team: [ME], opponents: [ADA] }));
		await expect.element(page.getByRole('region', { name: 'No estimate yet' })).toBeVisible();
		expect(form().elements()).toHaveLength(0);
		expect(checked).not.toHaveBeenCalled();
	});

	it('leaves the page as it was while it is off, with no words', async () => {
		const { checked, container } = await open({ available: async () => 'off' });
		await expect.poll(() => checked.mock.calls.length).toBe(1);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(form().elements()).toHaveLength(0);
		expect(container.textContent).not.toMatch(/score/i);
		await expect.element(page.getByTestId('win-percent')).toBeVisible();
	});

	it('shows the form when it can not tell', async () => {
		await open({ available: async () => 'unknown' });
		await expect.element(form()).toBeVisible();
	});
});

describe('a press with something wrong', () => {
	it('asks nothing with no kind chosen, and goes to that box first', async () => {
		const { asked } = await open();
		await button().click();
		await expect.element(kind()).toHaveFocus();
		await expect.element(kind()).toHaveAccessibleDescription('Choose the kind of match.');
		await expect.element(mine()).toHaveAccessibleDescription('Game 1: enter both scores.');
		// Only this form's errors: the players above are fine, and so is the date, which it hasn't.
		expect(alerts().elements()).toHaveLength(2);
		expect(asked).not.toHaveBeenCalled();
	});

	it('refuses a score that is not possible under its game', async () => {
		const { asked } = await open();
		await kind().selectOptions('League');
		await mine().fill('11');
		await theirs().fill('10');
		await button().click();
		await expect.element(mine()).toHaveFocus();
		await expect
			.element(mine())
			.toHaveAccessibleDescription('Game 1: the winner must win by 2 points.');
		// The settings decide it: 11-10 is a score with win by 1.
		await page.getByRole('radio', { name: '1', exact: true }).click();
		expect(alerts().elements()).toHaveLength(0);
		expect(asked).not.toHaveBeenCalled();
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(asked.mock.lastCall![0]).toMatchObject({ winBy: 1 });
	});

	it('says under the last game that the games do not finish the match', async () => {
		const { asked } = await open();
		await fillIn();
		await page.getByRole('button', { name: 'Add a game' }).click();
		await mine(2).fill('7');
		await theirs(2).fill('11');
		await button().click();
		await expect.element(mine(2)).toHaveFocus();
		await expect
			.element(mine(2))
			.toHaveAccessibleDescription('The games do not decide a best of 1, 3, or 5 match.');
		await expect.element(mine(1)).not.toHaveAttribute('aria-invalid');
		expect(asked).not.toHaveBeenCalled();
	});

	it('puts the game the backend refuses on its row, until it changes', async () => {
		const { asked } = await open({
			fetch: () =>
				Promise.reject(refusal(422, { fields: { 'query.games.0': ['Game 1: made-up refusal.'] } }))
		});
		await fillIn();
		await button().click();
		await expect.element(mine()).toHaveFocus();
		await expect.element(mine()).toHaveAccessibleDescription('Game 1: made-up refusal.');
		expect(alerts().elements()).toHaveLength(1);
		await theirs().fill('5');
		expect(alerts().elements()).toHaveLength(0);
		expect(asked).toHaveBeenCalledOnce();
	});

	it('keeps a wrong score from marking the players, and a wrong player from marking the score', async () => {
		const { asked } = await open();
		await button().click();
		await expect.element(kind()).toHaveFocus();
		await page.getByRole('button', { name: 'Remove Ada Finch' }).click();
		expect(form().elements()).toHaveLength(0);
		expect(alerts().elements()).toHaveLength(0);
		await chanceButton().click();
		await expect.element(page.getByText('Pick your opponent.')).toBeVisible();
		await pick(OPPONENT, BO);
		await chanceButton().click();
		await expect.element(form()).toBeVisible();
		// Nothing was pressed here since the form came back.
		expect(alerts().elements()).toHaveLength(0);
		await expect.element(mine()).not.toHaveAttribute('aria-invalid');
		expect(asked).not.toHaveBeenCalled();
	});
});

describe('the answer', () => {
	it('is your own change as sent, whoever won, with what was asked and the note', async () => {
		// A change that doesn't fit its score: the app prints it, and works out nothing.
		const { asked } = await open({ fetch: answerWith({ change: -1.2345 }) });
		await kind().selectOptions('Tournament');
		await page.getByRole('radio', { name: '15' }).click();
		for (const [game, a, b] of [
			[1, '15', '3'],
			[2, '9', '15'],
			[3, '15', '4']
		] as const) {
			if (game > 1) await page.getByRole('button', { name: 'Add a game' }).click();
			await mine(game).fill(a);
			await theirs(game).fill(b);
		}
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(asked).toHaveBeenCalledExactlyOnceWith({
			format: 'singles',
			team: [ME],
			opponents: [ADA],
			kind: 'tournament',
			gameTarget: 15,
			winBy: 2,
			bestOf: 3,
			games: [
				{ teamA: 15, teamB: 3 },
				{ teamA: 9, teamB: 15 },
				{ teamA: 15, teamB: 4 }
			]
		});
		await expect.element(page.getByTestId('score-change')).toMatchTextContent(/^−1\.23$/);
		await expect.element(page.getByTestId('score-change')).toHaveClass('text-danger');
		for (const text of [
			'By our estimate, your Singles rating would go down by 1.23.',
			'For 15–3, 9–15, 15–4 in a tournament match, best of 3 games to 15, win by 2, with side-out scoring.',
			"This is an estimate from pilot ratings, not a promise. The real change can differ: any match rated first changes the starting point, and a later recalculation can too. It hasn't been checked on singles matches yet."
		]) {
			await expect.element(answer()).toMatchTextContent(text);
		}
		await expect.element(answer()).not.toMatchTextContent('both teams');
		await expect
			.element(answer().getByRole('button', { name: 'Pilot rating, what this means' }))
			.toBeVisible();
	});

	it('is announced, and focus stays on the button', async () => {
		await open();
		await fillIn();
		await button().click();
		await expect
			.element(page.getByTestId('score-status'))
			.toMatchTextContent('By our estimate, your Singles rating would go up by 0.02.');
		await expect.element(button()).toHaveFocus();
		await expect.element(page.getByTestId('score-change')).toMatchTextContent(/^\+0\.02$/);
		await expect.element(page.getByTestId('score-change')).toHaveClass('text-success');
	});

	it('works from Enter in a score', async () => {
		await open();
		await fillIn();
		await userEvent.keyboard('{Enter}');
		await expect.element(answer()).toBeVisible();
	});

	it.each([
		[0.0021, 'Under 0.01', 'go up by less than 0.01.'],
		[-0.0021, 'Under 0.01', 'go down by less than 0.01.'],
		[0, 'No change', 'stay the same.']
	])('writes %d as "%s"', async (change, figure, does) => {
		await open({ fetch: answerWith({ change }) });
		await fillIn();
		await button().click();
		await expect.element(page.getByTestId('score-change')).toMatchTextContent(figure);
		await expect.element(page.getByTestId('score-change')).toHaveClass('text-secondary');
		await expect
			.element(answer())
			.toMatchTextContent(`By our estimate, your Singles rating would ${does}`);
	});

	it('shows why a win lowers the rating, word for word', async () => {
		const explanation = 'Made-up words, as the backend sent them.';
		await open({ fetch: answerWith({ change: -0.019, explanation }) });
		await fillIn();
		await button().click();
		await expect.element(answer().getByText(explanation, { exact: true })).toBeVisible();
		await expect.element(page.getByTestId('score-status')).toMatchTextContent(explanation);
	});

	it('shows a loss that raises the rating, with nothing added', async () => {
		await open();
		await kind().selectOptions('Verified rec play');
		await mine().fill('9');
		await theirs().fill('11');
		await button().click();
		await expect.element(page.getByTestId('score-change')).toMatchTextContent(/^\+0\.02$/);
		await expect
			.element(answer())
			.toMatchTextContent('For 9–11 in a verified rec play match, one game to 11');
	});

	it('says that a self-reported match needs both teams', async () => {
		await open();
		await fillIn();
		await kind().selectOptions('Self-reported');
		await button().click();
		await expect
			.element(answer())
			.toMatchTextContent('It assumes that both teams confirm the match.');
	});

	it('has no label when the backend does not call it a demonstration', async () => {
		await open({ fetch: answerWith({ demonstration: false }) });
		await fillIn();
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(answer().getByRole('button').elements()).toHaveLength(0);
	});

	it.each(['repeat_limit', 'not_counted'] as const)(
		'says why there is no change for %s, with no number and no label',
		async (outcome) => {
			const explanation = 'This made-up match would not count.';
			await open({ fetch: answerWith({ outcome, change: null, explanation }) });
			await fillIn();
			await button().click();
			const none = page.getByRole('region', { name: 'No change' });
			await expect.element(none.getByText(explanation, { exact: true })).toBeVisible();
			await expect.element(page.getByTestId('score-status')).toMatchTextContent(explanation);
			expect(page.getByTestId('score-change').elements()).toHaveLength(0);
			expect(none.getByRole('button').elements()).toHaveLength(0);
			await expect.element(none).not.toMatchTextContent('not a promise');
		}
	);

	it('names who has no rating', async () => {
		await open({ fetch: answerWith({ outcome: 'unrated', change: null, unrated: [ME, ADA] }) });
		await fillIn();
		await button().click();
		const sparse = page.getByRole('region', { name: 'No estimate yet' });
		const text =
			'You and Ada Finch have no Singles rating yet. An estimate needs a rating for every player.';
		await expect.element(sparse).toMatchTextContent(text);
		await expect.element(page.getByTestId('score-status')).toMatchTextContent(text);
		expect(sparse.getByRole('button').elements()).toHaveLength(0);
	});

	it.each<[string, () => Promise<void>]>([
		['the score', () => theirs().fill('5')],
		['the kind', () => kind().selectOptions('Tournament')],
		['the target', () => page.getByRole('radio', { name: '15' }).click()],
		['the margin', () => page.getByRole('radio', { name: '1', exact: true }).click()],
		['the games', () => page.getByRole('button', { name: 'Add a game' }).click()]
	])('goes when %s changes, with no error before the next press', async (_what, change) => {
		await open();
		await fillIn();
		await button().click();
		await expect.element(answer()).toBeVisible();
		await change();
		await expect.element(answer()).not.toBeInTheDocument();
		await expect.element(page.getByTestId('score-status')).toBeEmptyDOMElement();
		expect(alerts().elements()).toHaveLength(0);
	});

	it('goes with the chance when a player changes, and the typed score stays', async () => {
		const { asked, checked } = await open();
		await fillIn();
		await button().click();
		await expect.element(answer()).toBeVisible();
		await page.getByRole('button', { name: 'Remove Ada Finch' }).click();
		expect(form().elements()).toHaveLength(0);
		expect(answer().elements()).toHaveLength(0);
		await pick(OPPONENT, BO);
		await chanceButton().click();
		await expect.element(form()).toBeVisible();
		await expect.element(mine()).toHaveValue('11');
		await expect.element(theirs()).toHaveValue('7');
		await expect.element(kind()).toHaveValue('league');
		expect(answer().elements()).toHaveLength(0);
		expect(asked).toHaveBeenCalledOnce();
		await button().click();
		expect(asked.mock.lastCall![0]).toMatchObject({ opponents: [BO] });
		// The app's own check keeps its answer, so this is no second request.
		expect(checked.mock.calls.every(([, options]) => !options?.fresh)).toBe(true);
	});

	it('never shows late, beside another player', async () => {
		let finish = () => {};
		await open({
			fetch: (question) =>
				new Promise((resolve) => (finish = () => resolve(answerWith()(question))))
		});
		await fillIn();
		await button().click();
		await expect.element(page.getByText('Working out the change…')).toBeVisible();
		await page.getByRole('button', { name: 'Remove Ada Finch' }).click();
		await pick(OPPONENT, BO);
		await chanceButton().click();
		await expect.element(form()).toBeVisible();
		finish();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(answer().elements()).toHaveLength(0);
		await expect.element(button()).toHaveAttribute('aria-disabled', 'false');
	});
});

describe('while it waits and when it fails', () => {
	it('says that it is working, keeps focus, and asks once', async () => {
		let finish = () => {};
		const { asked } = await open({
			fetch: (question) =>
				new Promise((resolve) => (finish = () => resolve(answerWith()(question))))
		});
		await fillIn();
		await button().click();
		await expect.element(page.getByText('Working out the change…')).toBeVisible();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'true');
		(button().element() as HTMLButtonElement).click();
		await expect.element(button()).toHaveFocus();
		finish();
		await expect.element(answer()).toBeVisible();
		expect(asked).toHaveBeenCalledOnce();
	});

	it.each([
		[
			'a 503',
			refusal(503),
			"We can't try a score right now.",
			'Someone else may be trying one, or ratings are being recalculated. Try again in a moment.'
		],
		[
			'a 429',
			refusal(429, { retryAfter: 20 }),
			'Too many requests in a short time.',
			'Try again in 20 seconds.'
		],
		[
			'a 404 with scores still on',
			refusal(404),
			"We can't estimate this match.",
			"One of the players can't be found, or their account isn't active. Check who you picked."
		],
		['no connection', refusal(null), "We can't estimate this match.", 'The shared words.'],
		[
			'a refusal of something else',
			refusal(422, { fields: { 'query.team': ['Made up.'] } }),
			"We can't estimate this match.",
			'Something went wrong on our side. Wait a moment, then try again.'
		]
	])('says so after %s, keeps the form, and works on the next press', async (...problem) => {
		const [, error, title, text] = problem;
		let fails = true;
		await open({
			fetch: async (question) => {
				if (fails) throw error;
				return answerWith()(question);
			}
		});
		await fillIn();
		await button().click();
		await expect.element(alerts()).toMatchTextContent(title);
		await expect.element(alerts()).toMatchTextContent(text);
		await expect.element(button()).toHaveFocus();
		await expect.element(mine()).toHaveValue('11');
		fails = false;
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(alerts().elements()).toHaveLength(0);
	});

	it('moves focus to the notice when a press finds it turned off, and shows nothing later', async () => {
		let on = true;
		const { asked } = await open({
			fetch: () => {
				on = false;
				return Promise.reject(refusal(404));
			},
			available: async () => (on ? 'on' : 'off')
		});
		await fillIn();
		await button().click();
		const notice = page.getByText("Trying a score isn't available right now.");
		await expect.element(notice).toHaveFocus();
		expect(form().elements()).toHaveLength(0);
		expect(alerts().elements()).toHaveLength(0);
		await expect.element(page.getByTestId('win-percent')).toBeVisible();
		await page.getByRole('button', { name: 'Remove Ada Finch' }).click();
		await pick(OPPONENT, BO);
		await chanceButton().click();
		await expect.element(page.getByTestId('win-percent')).toBeVisible();
		expect(notice.elements()).toHaveLength(0);
		expect(form().elements()).toHaveLength(0);
		expect(asked).toHaveBeenCalledOnce();
	});
});
