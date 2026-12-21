/** Sending the right score in Simple view: a correction (frontend#760). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { back, fakePage, gotos, reload, startAt } from '../simple-check-history.svelte.js';
import { conflict, signInTamsin, toCheck } from '../simple-check-testing.js';
import SimpleMatchView from './simple-match-view.svelte';

const notFound = () =>
	new AppError({
		kind: 'not_found',
		status: 404,
		code: 'not_found',
		message: 'Not found.',
		fields: {}
	});
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import * as recordMatch from '#lib/features/record-match/index.js';
import { userEvent } from 'vitest/browser';
import { TAMSIN } from '../testing.js';

// The services, the router and the page state are stand-ins. `simple-check-testing` keeps a
// made-up history, so the steps and the back button can be checked.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	confirmMatch: vi.fn(),
	disputeMatch: vi.fn(),
	findHold: vi.fn(),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	getMatch: vi.fn()
}));
vi.mock('$app/navigation', async () => ({
	goto: (await import('../simple-check-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('../simple-check-history.svelte.js')).fakePage
}));
vi.mock('../step-back.js', async () => ({
	stepBack: (await import('../simple-check-history.svelte.js')).back
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const mocked = vi.mocked(services);

/** The API has these matches, and none is held. */
function have(...matches: Match[]) {
	mocked.getMatch.mockImplementation(async (code) => {
		const found = matches.find((m) => m.code === code);
		if (!found) throw notFound();
		return found;
	});
}

beforeEach(() => {
	vi.resetAllMocks();
	signInTamsin();
	mocked.findHold.mockResolvedValue(null);
	mocked.findOrganizerDispute.mockResolvedValue(null);
	mocked.findOrganizerVoidDispute.mockResolvedValue(null);
	vi.spyOn(needsYou, 'refresh').mockResolvedValue();
	vi.spyOn(needsYou, 'read').mockResolvedValue([]);
});

afterEach(() => {
	session.reset();
	vi.restoreAllMocks();
});

const h1 = (name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });
vi.mock('#lib/features/record-match/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/record-match/index.js')>()),
	correctMatch: vi.fn()
}));
const correctMatch = vi.mocked(recordMatch.correctMatch);

const CORRECTION = toCheck({
	code: buildCode('match', 'FXD00000009') as MatchCode,
	confirmedBySide: { a: true, b: false },
	viewerDecision: 'confirm',
	viewerState: 'waiting'
});

const validation = (fields: Record<string, string[]>) =>
	new AppError({ kind: 'validation', status: 422, code: 'invalid', message: 'Invalid.', fields });

const game = (n: number) => page.getByRole('group', { name: `Game ${n}` });

async function toFix(match: Match = toCheck()) {
	have(match);
	startAt(match.code);
	const screen = await render(SimpleMatchView, { code: match.code });
	await button('No, something is wrong').click();
	await button('The score is wrong').click();
	await expect.element(h1('What was the right score?')).toBeVisible();
	return screen;
}

describe('What was the right score?', () => {
	it('starts from the match, from the player side', async () => {
		await toFix();
		await expect.element(game(1).getByRole('textbox', { name: 'Your team' })).toHaveValue('11');
		await expect.element(game(1).getByRole('textbox', { name: 'Other team' })).toHaveValue('7');
		await expect.element(game(3).getByRole('textbox', { name: 'Other team' })).toHaveValue('4');
	});

	it('puts an error at its game and moves focus to it', async () => {
		await toFix();
		const field = game(1).getByRole('textbox', { name: 'Your team' });
		await userEvent.clear(field);
		await button('Check the new score').click();
		await expect.element(game(1).getByText('Game 1: enter both scores.')).toBeVisible();
		await expect.element(field).toHaveFocus();
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
		expect(fakePage.state.simpleCheck).toBe('fix');
	});

	it('sends the right score after the player checks it', async () => {
		const match = toCheck();
		correctMatch.mockResolvedValue({ match: CORRECTION });
		const screen = await toFix(match);
		await button('+ 1 point, other team, game 1').click();
		await button('+ 1 point, other team, game 1').click();
		const third = game(3).getByRole('textbox', { name: 'Other team' });
		await userEvent.clear(third);
		await userEvent.type(third, '6');
		await button('Check the new score').click();

		await expect.element(h1('Send the right score?')).toBeVisible();
		await expect.element(page.getByText('Game 1: your team 11, other team 9')).toBeVisible();
		await expect.element(page.getByText('Game 3: your team 11, other team 6')).toBeVisible();
		expect(correctMatch).not.toHaveBeenCalled();
		await button('Yes, send the right score').click();

		await expect.poll(() => correctMatch.mock.calls.length).toBe(1);
		const [code, input, own] = correctMatch.mock.calls[0];
		expect(code).toBe(match.code);
		expect(own).toBe(TAMSIN);
		expect(input.games).toEqual([
			{ teamA: 11, teamB: 9 },
			{ teamA: 9, teamB: 11 },
			{ teamA: 11, teamB: 6 }
		]);
		await expect.poll(() => gotos.at(-1)?.url).toBe(`/matches/${CORRECTION.code}`);
		expect(gotos.at(-1)?.opts).toMatchObject({ replace: true, state: { simpleCheck: 'fix-sent' } });

		// The route opens the correction's page.
		screen.unmount();
		have(CORRECTION);
		await render(SimpleMatchView, { code: CORRECTION.code });
		await expect.element(h1('Right score sent')).toBeVisible();
		await expect.element(page.getByText('The other team will be asked to check it.')).toBeVisible();
	});

	it('goes back to the fix with No, change it again', async () => {
		await toFix();
		await button('+ 1 point, other team, game 1').click();
		await button('+ 1 point, other team, game 1').click();
		await button('Check the new score').click();
		await button('No, change it again').click();
		await expect.element(h1('What was the right score?')).toBeVisible();
		await expect.element(game(1).getByRole('textbox', { name: 'Other team' })).toHaveValue('9');
	});

	it('takes the backend refusal of a game back to that game', async () => {
		correctMatch.mockRejectedValue(validation({ 'games.1': ['Game 2: a score is wrong.'] }));
		await toFix();
		await button('Check the new score').click();
		await button('Yes, send the right score').click();
		await expect.element(h1('What was the right score?')).toBeVisible();
		await expect.element(game(2).getByText('Game 2: a score is wrong.')).toBeVisible();
		await expect.element(game(2).getByRole('textbox', { name: 'Your team' })).toHaveFocus();
	});

	it('says the standard view can change the other details when the backend refuses one', async () => {
		correctMatch.mockRejectedValue(validation({ played_on: ['The date is wrong.'] }));
		await toFix();
		await button('Check the new score').click();
		await button('Yes, send the right score').click();
		await expect.element(h1('What was the right score?')).toBeVisible();
		const error = page.getByText(/The date is wrong\./);
		await expect.element(error).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Correct the score in the standard view' }))
			.toHaveAttribute('href', `/matches/${toCheck().code}/correct`);
	});

	it('shows where the match stands after a 409', async () => {
		const match = toCheck();
		correctMatch.mockRejectedValue(conflict());
		await toFix(match);
		await button('Check the new score').click();
		have({
			...match,
			status: 'confirmed',
			viewerState: 'confirmed',
			confirmedBySide: { a: true, b: true }
		});
		await button('Yes, send the right score').click();
		await expect.element(h1('This match changed')).toBeVisible();
		await expect.element(page.getByText("This match can't be corrected now")).toBeVisible();
	});

	it('says why on the page when the send fails otherwise', async () => {
		correctMatch.mockRejectedValue(
			new AppError({ kind: 'network', status: 0, code: 'network', message: 'Offline.', fields: {} })
		);
		await toFix();
		await button('Check the new score').click();
		await button('Yes, send the right score').click();
		await expect.element(page.getByRole('alert')).toHaveFocus();
		await expect.element(h1('Send the right score?')).toBeVisible();
	});
});

describe('the steps in the history', () => {
	it('goes back one step with the back button on each step', async () => {
		await toFix();
		await button('Check the new score').click();
		await expect.element(h1('Send the right score?')).toBeVisible();
		back();
		await expect.element(h1('What was the right score?')).toBeVisible();
		back();
		await expect.element(h1('What is wrong?')).toBeVisible();
		back();
		await expect.element(h1('Is this score right?')).toBeVisible();
	});

	const reach: Record<string, string[]> = {
		wrong: ['No, something is wrong'],
		fix: ['No, something is wrong', 'The score is wrong'],
		'fix-ask': ['No, something is wrong', 'The score is wrong', 'Check the new score'],
		dispute: ['No, something is wrong', 'The match did not happen, or the players are wrong']
	};
	for (const [step, presses] of Object.entries(reach)) {
		it(`shows the first step after a reload on ${step}`, async () => {
			const match = toCheck();
			have(match);
			startAt(match.code);
			const screen = await render(SimpleMatchView, { code: match.code });
			for (const name of presses) await button(name).click();
			expect(fakePage.state.simpleCheck).toBe(step);
			screen.unmount();
			reload();
			await render(SimpleMatchView, { code: match.code });
			await expect.element(h1('Is this score right?')).toBeVisible();
		});
	}

	it('never shows the check of a score from a later visit without its checked games', async () => {
		const match = toCheck();
		have(match);
		startAt(match.code);
		fakePage.state = { simpleCheck: 'fix-ask' };
		await render(SimpleMatchView, { code: match.code });
		await expect.element(h1('Is this score right?')).toBeVisible();
	});
});
