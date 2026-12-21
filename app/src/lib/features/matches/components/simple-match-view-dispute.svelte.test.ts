/** Saying a match is wrong (a dispute) in Simple view (frontend#760). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { needsYou } from '../needs-you.svelte.js';
import * as services from '../services.js';
import { back, fakePage, startAt } from '../simple-check-history.svelte.js';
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
import {
	CORRECT_AFTER_DISPUTE,
	CORRECT_EVENT_NOTE,
	DISPUTE_ENDS,
	DISPUTE_USED
} from '../status.js';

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

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };

const disputed = (match: Match): Match => ({
	...match,
	status: 'disputed',
	viewerState: 'disputed',
	viewerDecision: 'dispute',
	canDispute: false,
	canWithdrawDispute: true
});

async function open(match: Match) {
	have(match);
	startAt(match.code);
	await render(SimpleMatchView, { code: match.code });
	await expect.element(h1('Is this score right?')).toBeVisible();
}

describe('No, something is wrong', () => {
	it('asks what is wrong when the player may correct the match', async () => {
		await open(toCheck());
		await button('No, something is wrong').click();
		await expect.element(h1('What is wrong?')).toHaveFocus();
		await expect.element(button('The score is wrong')).toBeVisible();
		await expect
			.element(button('The match did not happen, or the players are wrong'))
			.toBeVisible();
		expect(fakePage.state.simpleCheck).toBe('wrong');
		await button('Go back to the score').click();
		await expect.element(h1('Is this score right?')).toBeVisible();
	});

	it('goes straight to the dispute, with the reason, when the player can not correct', async () => {
		await open(toCheck({ event: EVENT }));
		await button('No, something is wrong').click();
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
		await expect.element(page.getByText(CORRECT_EVENT_NOTE)).toBeVisible();
	});

	it('says a confirmed report can not be corrected, and that a dispute is for a wrong score too', async () => {
		await open(toCheck({ status: 'confirmed', viewerState: 'needs-you' }));
		await button('No, something is wrong').click();
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
		await expect
			.element(
				page.getByText(
					`This match is confirmed, so it can't be corrected. ${CORRECT_AFTER_DISPUTE}`
				)
			)
			.toBeVisible();
		await expect
			.element(
				page.getByText('If the score or the players are wrong, you can say the match is wrong.')
			)
			.toBeVisible();
		await expect
			.element(
				page.getByText('Do this when the match did not happen, or the wrong players are named.')
			)
			.not.toBeInTheDocument();
	});
});

describe('Say this match is wrong?', () => {
	async function toDispute(match: Match) {
		await open(match);
		await button('No, something is wrong').click();
		await button('The match did not happen, or the players are wrong').click();
		await expect.element(h1('Say this match is wrong?')).toBeVisible();
	}

	it('says what a dispute does and that it can be made once, before the player presses', async () => {
		await toDispute(toCheck());
		await expect
			.element(
				page.getByText(
					"This marks the match as disputed, and it doesn't count while it's disputed."
				)
			)
			.toBeVisible();
		await expect
			.element(
				page.getByText(
					/you can only dispute a match once.*can't dispute this match again after you withdraw/
				)
			)
			.toBeVisible();
		expect(mocked.disputeMatch).not.toHaveBeenCalled();
	});

	it('disputes the match and says how a dispute ends', async () => {
		const match = toCheck();
		mocked.disputeMatch.mockResolvedValue(disputed(match));
		await toDispute(match);
		await button('Yes, say the match is wrong').click();
		await expect.element(h1('You said this match is wrong')).toHaveFocus();
		await expect.element(page.getByText(new RegExp(DISPUTE_ENDS.slice(0, 40)))).toBeVisible();
		expect(fakePage.state.simpleCheck).toBe('disputed');
		// The ending replaced the dispute step, so back goes to "What is wrong?", which no longer holds.
		have(disputed(match));
		back();
		await expect.element(h1('Doubles · Sat 14 Nov')).toBeVisible();
	});

	it('says the player disputed it once already when the dispute changed nothing', async () => {
		const match = toCheck();
		mocked.disputeMatch.mockResolvedValue(match);
		await toDispute(match);
		await button('Yes, say the match is wrong').click();
		await expect.element(page.getByRole('alert')).toHaveTextContent(DISPUTE_USED);
		await expect.element(page.getByRole('alert')).toHaveFocus();
	});

	it('goes back one step with No, keep the match', async () => {
		await toDispute(toCheck());
		await button('No, keep the match').click();
		await expect.element(h1('What is wrong?')).toBeVisible();
	});

	it('shows where the match stands after a 409', async () => {
		const match = toCheck();
		mocked.disputeMatch.mockRejectedValue(conflict());
		await toDispute(match);
		have({ ...match, status: 'voided', viewerState: 'voided', canDispute: false });
		await button('Yes, say the match is wrong').click();
		await expect.element(h1('This match changed')).toBeVisible();
		await expect.element(page.getByText('Voided', { exact: true })).toBeVisible();
	});
});
