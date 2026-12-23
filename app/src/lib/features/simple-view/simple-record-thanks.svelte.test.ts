/** Once OPEN's pilot is open, Simple view thanks a player whose match was sent (frontend#912). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { DUPLICATE_MESSAGE } from '#lib/features/record-match/index.js';
import {
	button,
	fullDraft,
	group,
	h1,
	openRecord,
	playedWith,
	recorded
} from './simple-record-testing.js';

vi.mock('#lib/pilot.js', () => ({ PILOT_OPEN: true }));
// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

const THANKS = 'Thanks for helping build OPEN.';
const EARLIER = buildCode('match', 'MAT3333CCCC') as MatchCode;
const earlier: Match = { ...playedWith('oren', 'bea', 'kit'), code: EARLIER };

const thanks = () => page.getByText(THANKS).elements();

async function send(options: Parameters<typeof openRecord>[0] = {}, refusal?: AppError) {
	const opened = await openRecord({ draft: fullDraft(), ...options });
	if (refusal) opened.submit.mockRejectedValueOnce(refusal);
	await button('Check the match').click();
	await button('Yes, send the match').click();
	return opened;
}

/** The ending has the title, the thanks and then who checks the score, and the title is described. */
async function expectThanked(line: string) {
	await expect.element(h1('Match sent')).toHaveFocus();
	await expect.element(h1('Match sent')).toHaveAccessibleDescription(THANKS);
	expect(thanks()).toHaveLength(1);
	const who = page.getByText(line, { exact: true });
	await expect.element(who).toBeVisible();
	expect(
		thanks()[0].compareDocumentPosition(who.element()) & Node.DOCUMENT_POSITION_FOLLOWING
	).toBeTruthy();
	await expect.element(page.getByRole('link', { name: 'See the match' })).toBeVisible();
}

describe('the thanks in Simple view with the pilot open', () => {
	it('comes with a doubles match that was sent, and is read with the title', async () => {
		await send({ answers: [recorded()] });
		await expectThanked('The other team will be asked to check the score.');
	});

	it('comes with a singles match that was sent', async () => {
		await send({
			draft: fullDraft({ format: 'singles' }),
			answers: [recorded()]
		});
		await expectThanked('The other player will be asked to check the score.');
	});

	it('waits for the answer about the same teams, and comes after Yes', async () => {
		await send({ answers: [{ ask: [earlier] }, recorded()] });
		await expect.element(h1('Did you play these teams again?')).toBeVisible();
		expect(thanks()).toHaveLength(0);
		await button('Yes, we played again').click();
		await expectThanked('The other team will be asked to check the score.');
	});

	it('does not come when the player says it is the same match', async () => {
		const { onsame } = await send({ answers: [{ ask: [earlier] }] });
		await button("No, it's the same match").click();
		await vi.waitFor(() => expect(onsame).toHaveBeenCalledWith(EARLIER));
		expect(thanks()).toHaveLength(0);
	});

	it('does not come with a match saved on the device', async () => {
		await send(
			{},
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'Offline.',
				fields: {}
			})
		);
		await expect.element(h1('Match saved on this device')).toBeVisible();
		expect(thanks()).toHaveLength(0);
		expect(h1('Match saved on this device').element().hasAttribute('aria-describedby')).toBe(false);
	});

	it('does not come with a match that OPEN already has', async () => {
		await send(
			{},
			new AppError({
				kind: 'duplicate',
				status: 409,
				code: 'duplicate_match',
				message: 'Refused.',
				fields: {},
				existingCode: EARLIER
			})
		);
		await expect.element(page.getByText(DUPLICATE_MESSAGE)).toBeVisible();
		expect(thanks()).toHaveLength(0);
	});

	it('does not come with a match the backend refused', async () => {
		await send(
			{},
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'invalid',
				message: 'Invalid.',
				fields: { 'games.1': ['Game 2 is not a finished game.'] }
			})
		);
		await expect.element(group('Game 2').getByText('Game 2 is not a finished game.')).toBeVisible();
		expect(thanks()).toHaveLength(0);
	});
});
