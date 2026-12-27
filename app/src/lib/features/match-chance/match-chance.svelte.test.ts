import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import MatchChanceForm from './match-chance.svelte';
import type { ChanceAnswerable, ChancePlayer, ChanceQuestion, MatchChance } from './services.js';

// Every state of the page's form and answer. Made-up players, ratings and chances.

const code = (random: string) => buildCode('player', random) as PlayerCode;
const ME = code('4RWN8TQ');
const ADA = code('9HJD3XK');
const BO = code('M2CF7YP');
const CLEO = code('T6BZ0NQ');
/** A code whose name never comes. */
const NAMELESS = code('QQQQQQQ');
const NAMES: Record<string, string> = {
	[ADA]: 'Ada Finch',
	[BO]: 'Bo Reed',
	[CLEO]: 'Cleo Marsh'
};

const lookup = async (wanted: PlayerCode): Promise<SearchResult> =>
	NAMES[wanted]
		? { ok: true, items: [{ code: wanted, name: NAMES[wanted] }] }
		: { ok: false, kind: 'offline', retryAfter: null };

function answerTo(question: ChanceQuestion, unrated: string[] = []): MatchChance {
	const player = (side: ChancePlayer['side']) => (one: string, index: number) => ({
		code: one,
		side,
		rating: unrated.includes(one)
			? null
			: ({ value: 3.417 + index / 10, reliabilityLevel: index ? 'building' : 'reliable' } as const)
	});
	return {
		format: question.format,
		gameTarget: 11,
		winBy: 2,
		bestOf: 1,
		winPercent: unrated.length > 0 ? null : 62,
		players: [...question.team.map(player('team')), ...question.opponents.map(player('opponents'))],
		unrated,
		demonstration: true
	};
}

/** Trying a score is off: score-change.svelte.test.ts has it. */
const score = { fetch: () => Promise.reject(refusal(404)), available: async () => 'off' as const };

const refusal = (status: number) =>
	new AppError({
		kind: status === 404 ? 'not_found' : 'server',
		status,
		code: 'x',
		message: 'x',
		fields: {}
	});

async function open({
	format = 'doubles',
	fetch = async (question) => answerTo(question),
	available = async () => 'on'
}: {
	format?: 'singles' | 'doubles';
	fetch?: (question: ChanceQuestion) => Promise<MatchChance>;
	available?: () => Promise<ChanceAnswerable>;
} = {}) {
	const spy = vi.fn(fetch);
	const deps = { fetch: spy, available };
	const props = { own: ME, name: 'Tamsin Vale', format, lookup, deps, score };
	const screen = await render(MatchChanceForm, props);
	return { ...screen, fetch: spy, props };
}

const button = () => page.getByRole('button', { name: 'Check your chance' });
const PARTNER = 'Your partner: name or OPEN Code';
const FIRST = 'First opponent: name or OPEN Code';
const SECOND = 'Second opponent: name or OPEN Code';
const OPPONENT = 'Your opponent: name or OPEN Code';

async function add(label: string, wanted: string) {
	await page.getByLabelText(label).fill(wanted);
	await userEvent.keyboard('{Enter}');
	await expect
		.element(page.getByRole('button', { name: `Remove ${NAMES[wanted] ?? wanted}` }))
		.toBeVisible();
}

async function addDoubles() {
	await add(PARTNER, ADA);
	await add(FIRST, BO);
	await add(SECOND, CLEO);
}

const answer = () => page.getByRole('region', { name: 'Your estimated chance' });
const badge = () => page.getByRole('button', { name: 'Pilot rating, what this means' });

afterEach(() => cleanup());

describe('the form', () => {
	it('starts with you on your team, and no answer', async () => {
		const { fetch } = await open();
		await expect.element(page.getByRole('group', { name: "Who's playing?" })).toBeVisible();
		await expect.element(page.getByRole('group', { name: 'Your team' })).toMatchTextContent(ME);
		await expect.element(page.getByLabelText(PARTNER)).toBeVisible();
		await expect.element(button()).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
		expect(page.getByRole('region').elements()).toHaveLength(0);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('says who to pick on a press, asks nothing, and goes to the first empty box', async () => {
		const { fetch } = await open();
		await button().click();
		for (const text of [
			'Pick your partner.',
			'Pick your first opponent.',
			'Pick your second opponent.'
		]) {
			await expect.element(page.getByText(text)).toBeVisible();
		}
		await expect.element(page.getByLabelText(PARTNER)).toHaveFocus();
		await expect.element(page.getByLabelText(PARTNER)).toHaveAttribute('aria-invalid', 'true');
		expect(fetch).not.toHaveBeenCalled();
	});

	it('asks for one opponent in singles', async () => {
		const { fetch } = await open({ format: 'singles' });
		expect(page.getByLabelText(PARTNER).elements()).toHaveLength(0);
		await button().click();
		await expect.element(page.getByText('Pick your opponent.')).toBeVisible();
		await add(OPPONENT, ADA);
		await button().click();
		await expect.element(answer()).toMatchTextContent('You have an estimated 62% chance to win.');
		expect(fetch).toHaveBeenCalledExactlyOnceWith({
			format: 'singles',
			team: [ME],
			opponents: [ADA]
		});
	});

	it('takes a code still in the box when the button is pressed', async () => {
		const { fetch } = await open({ format: 'singles' });
		await page.getByLabelText(OPPONENT).fill(ADA);
		// Pressed in the page, so the box doesn't lose focus first, which would take the code itself.
		(button().element() as HTMLButtonElement).click();
		await expect.element(answer()).toBeVisible();
		expect(fetch).toHaveBeenCalledOnce();
	});

	it('leaves the players of doubles out of a singles question, and finds one picked twice', async () => {
		const { fetch, rerender, props } = await open();
		await add(PARTNER, ADA);
		await rerender({ ...props, format: 'singles' });
		await add(OPPONENT, ADA);
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(fetch).toHaveBeenLastCalledWith({ format: 'singles', team: [ME], opponents: [ADA] });

		await rerender({ ...props, format: 'doubles' });
		await add(SECOND, BO);
		await button().click();
		await expect.element(page.getByText('This player is already in the match.')).toBeVisible();
		expect(fetch).toHaveBeenCalledOnce();
	});
});

describe('the answer', () => {
	it('is one percentage, called an estimate, with each rating as sent', async () => {
		const { fetch } = await open();
		await addDoubles();
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(fetch).toHaveBeenCalledExactlyOnceWith({
			format: 'doubles',
			team: [ME, ADA],
			opponents: [BO, CLEO]
		});
		await expect.element(page.getByTestId('win-percent')).toMatchTextContent(/^62%$/);
		for (const text of [
			'Your team has an estimated 62% chance to win.',
			'For one game to 11, win by 2, with side-out scoring.',
			'This is an estimate from pilot ratings, not a promise. It can change when ratings do.'
		]) {
			await expect.element(answer()).toMatchTextContent(text);
		}
		await expect.element(answer()).not.toMatchTextContent('singles');
		// The other team's chance is never worked out.
		await expect.element(answer()).not.toMatchTextContent('38%');
		expect(badge().elements()).toHaveLength(1);

		const rows = (name: string) =>
			page
				.getByRole('list', { name })
				.getByRole('listitem')
				.elements()
				.map((row) => row.textContent!.replace(/\s+/g, ' ').trim());
		expect(rows('Your team')[0]).toMatch(/Tamsin Vale ,You 3\.42 Reliable/);
		expect(rows('Your team')[1]).toMatch(/Ada Finch 3\.52 Building/);
		expect(rows('Opponents')[0]).toMatch(/Bo Reed 3\.42 Reliable/);
		expect(rows('Opponents')[1]).toMatch(/Cleo Marsh 3\.52 Building/);
	});

	it('is announced, and focus stays on the button', async () => {
		await open({ format: 'singles' });
		await add(OPPONENT, ADA);
		await button().click();
		await expect
			.element(page.getByTestId('chance-status'))
			.toMatchTextContent('You have an estimated 62% chance to win.');
		await expect.element(button()).toHaveFocus();
	});

	it('says singles has not been checked', async () => {
		await open({ format: 'singles' });
		await add(OPPONENT, ADA);
		await button().click();
		await expect
			.element(answer())
			.toMatchTextContent("It hasn't been checked on singles matches yet.");
	});

	it('shows the code of a player whose name the app does not have', async () => {
		await open({ format: 'singles' });
		await add(OPPONENT, NAMELESS);
		await button().click();
		await expect
			.element(page.getByRole('list', { name: 'Opponents' }))
			.toMatchTextContent(NAMELESS);
	});

	it('has no percentage when players have no rating, and names them', async () => {
		await open({ fetch: async (question) => answerTo(question, [ME, BO]) });
		await addDoubles();
		await button().click();
		const sparse = page.getByRole('region', { name: 'No estimate yet' });
		const text =
			'You and Bo Reed have no Doubles rating yet. An estimate needs a rating for every player.';
		await expect.element(sparse).toMatchTextContent(text);
		await expect.element(page.getByTestId('chance-status')).toMatchTextContent(text);
		await expect.element(sparse).not.toMatchTextContent('%');
		expect(sparse.getByText('No Doubles rating yet', { exact: true }).elements()).toHaveLength(2);
		// The other two show their ratings, so the badge is there.
		expect(badge().elements()).toHaveLength(1);
	});

	it('has no Pilot rating label when no rating shows', async () => {
		await open({
			format: 'singles',
			fetch: async (question) => answerTo(question, [ME, ADA])
		});
		await add(OPPONENT, ADA);
		await button().click();
		await expect.element(page.getByRole('region', { name: 'No estimate yet' })).toBeVisible();
		expect(badge().elements()).toHaveLength(0);
	});

	it('goes when a player or the format changes', async () => {
		const { rerender, props } = await open();
		await addDoubles();
		await button().click();
		await expect.element(answer()).toBeVisible();
		await page.getByRole('button', { name: 'Remove Bo Reed' }).click();
		await expect.element(answer()).not.toBeInTheDocument();
		await expect.element(page.getByTestId('chance-status')).toBeEmptyDOMElement();
		// An empty box after an answer is no error until the next press.
		expect(page.getByText('Pick your first opponent.').elements()).toHaveLength(0);

		await add(FIRST, BO);
		await button().click();
		await expect.element(answer()).toBeVisible();
		await rerender({ ...props, format: 'singles' });
		await expect.element(answer()).not.toBeInTheDocument();
	});
});

describe('while it waits and when it fails', () => {
	it('says that it is working, keeps focus, and asks once', async () => {
		let finish = () => {};
		const { fetch } = await open({
			format: 'singles',
			fetch: (question) => new Promise((resolve) => (finish = () => resolve(answerTo(question))))
		});
		await add(OPPONENT, ADA);
		await button().click();
		await expect.element(page.getByText('Working out the estimate…')).toBeVisible();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'true');
		await expect.element(button()).toHaveFocus();
		(button().element() as HTMLButtonElement).click();
		finish();
		await expect.element(answer()).toBeVisible();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'false');
		expect(fetch).toHaveBeenCalledOnce();
	});

	it('says a player can not be found after a 404, with estimates on', async () => {
		await open({ format: 'singles', fetch: () => Promise.reject(refusal(404)) });
		await add(OPPONENT, NAMELESS);
		await button().click();
		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent(
				/We can't estimate this match\.\s+One of the players can't be found, or their account isn't active\. Check who you picked\./
			);
		await expect.element(button()).toHaveFocus();
	});

	it('says to try later after a 503, and works on the next press', async () => {
		let fails = true;
		await open({
			format: 'singles',
			fetch: async (question) => {
				if (fails) throw refusal(503);
				return answerTo(question);
			}
		});
		await add(OPPONENT, ADA);
		await button().click();
		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent(/Estimates aren't available right now\.\s+Try again later\./);
		fails = false;
		await button().click();
		await expect.element(answer()).toBeVisible();
		expect(page.getByRole('alert').elements()).toHaveLength(0);
	});
});

describe('with estimates off', () => {
	it('says so, with no form and no error', async () => {
		await open({ available: async () => 'off' });
		await expect.element(page.getByText("Estimates aren't available yet.")).toBeVisible();
		expect(button().elements()).toHaveLength(0);
		expect(page.getByRole('alert').elements()).toHaveLength(0);
	});

	it('shows the form when it can not tell', async () => {
		await open({ available: async () => 'unknown' });
		await expect.element(button()).toBeVisible();
	});

	it('waits for the answer before it shows either', async () => {
		let tell: (answer: ChanceAnswerable) => void = () => {};
		await open({ available: () => new Promise((resolve) => (tell = resolve)) });
		await expect
			.element(page.getByRole('status'))
			.toMatchTextContent('Checking if estimates are available…');
		expect(button().elements()).toHaveLength(0);
		tell('on');
		await expect.element(button()).toBeVisible();
	});

	it('moves focus to the notice when a question finds them turned off', async () => {
		let on = true;
		await open({
			format: 'singles',
			fetch: () => {
				on = false;
				return Promise.reject(refusal(404));
			},
			available: async () => (on ? 'on' : 'off')
		});
		await add(OPPONENT, ADA);
		await button().click();
		await expect.element(page.getByText("Estimates aren't available yet.")).toHaveFocus();
		expect(button().elements()).toHaveLength(0);
	});
});
