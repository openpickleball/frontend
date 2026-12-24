/**
 * The ending of a match kept on the device follows that match in the offline queue (frontend#936).
 * The queue is a real one over a memory store. Made-up players.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the app's styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { type Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { MATCH_THANKS } from '#lib/features/record-match/index.js';
import { RECORDED, button, fullDraft, h1, openRecord, testQueue } from './simple-record-testing.js';

vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));
afterEach(async () => {
	await cleanup();
	session.reset();
});

const NO_CONNECTION =
	"There is no connection right now. We'll send the match when this device is back online.";
const SENDING = "We're sending it now.";
const NOT_YET = "We couldn't send it yet. We'll try again when you open the app.";
const SAVED = 'Match saved on this device';

const sentMatch = { kind: 'sent', match: { code: RECORDED } as unknown as Match } as const;
const refused = (kind: 'invalid' | 'duplicate') =>
	({ kind: 'refused', problem: { kind, message: 'Refused.', fields: {} } }) as const;
const ask = () => ({ kind: 'ask' as const, earlier: [{ code: RECORDED } as unknown as Match] });

/** Record a match with no connection, so its ending shows. */
async function toQueued(draft = fullDraft()) {
	const outbox = await testQueue();
	const opened = await openRecord({ draft, outbox: outbox.queue });
	opened.submit.mockRejectedValueOnce(
		new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: 'Offline.',
			fields: {}
		})
	);
	await button('Check the match').click();
	await button('Yes, send the match').click();
	await expect.element(h1(SAVED)).toBeVisible();
	return { ...opened, outbox, id: () => outbox.queue.items[0].id };
}

const text = (words: string) => page.getByText(words, { exact: true });
const gone = async (words: string) => await expect.element(text(words)).not.toBeInTheDocument();
const seeTheMatch = () => page.getByRole('link', { name: 'See the match' });

/** The ending itself is never a live region: the toast and the queue's notice announce. */
function expectNotLive(title: string) {
	const ending = h1(title).element().closest('.grid')!.parentElement!;
	expect(ending.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull();
	expect(ending.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull();
}

describe('while the match waits', () => {
	it('says there is no connection only while there is none', async () => {
		const { outbox } = await toQueued();
		await expect.element(text(NO_CONNECTION)).toBeVisible();

		outbox.setOnline(true);
		await expect.element(text(SENDING)).toBeVisible();
		await gone(NO_CONNECTION);

		// The server could not be reached, though the device is online.
		await outbox.answer({ kind: 'retry', offline: true });
		await expect.element(text(NOT_YET)).toBeVisible();
		await gone(NO_CONNECTION);
		await expect.element(h1(SAVED)).toBeVisible();

		outbox.setOnline(false);
		await expect.element(text(NO_CONNECTION)).toBeVisible();
		await expect
			.element(text('The other team is asked to check the score once it is sent.'))
			.toBeVisible();
	});

	it('says what the queue waits for', async () => {
		const { outbox } = await toQueued();
		outbox.setOnline(true);
		await outbox.answer({ kind: 'signin' });
		await expect.element(text('Your session ended. Sign in again to send it.')).toBeVisible();
		await gone(NO_CONNECTION);
		await expect.element(h1(SAVED)).toBeVisible();
	});
});

describe('once the match is sent', () => {
	it('says so by itself, with the match, and keeps focus where it was', async () => {
		const { outbox } = await toQueued();
		await expect.element(h1(SAVED)).toHaveFocus();
		const heading = h1(SAVED).element();

		outbox.setOnline(true);
		await outbox.answer(sentMatch);

		await expect.element(h1('Match sent')).toBeVisible();
		expect(h1('Match sent').element()).toBe(heading);
		expect(document.activeElement).toBe(heading);
		await expect.element(text('The other team will be asked to check the score.')).toBeVisible();
		await gone(NO_CONNECTION);
		await gone(SENDING);
		await expect.element(seeTheMatch()).toHaveAttribute('href', `/matches/${RECORDED}`);
		if (MATCH_THANKS) await expect.element(text(MATCH_THANKS)).toBeVisible();
		expectNotLive('Match sent');
	});

	it('offers no match page when its code is not known', async () => {
		const { outbox } = await toQueued(fullDraft({ format: 'singles' }));
		outbox.setOnline(true);
		await outbox.answer({ kind: 'sent', match: null });
		await expect.element(h1('Match sent')).toBeVisible();
		await expect.element(text('The other player will be asked to check the score.')).toBeVisible();
		expect(seeTheMatch().elements()).toHaveLength(0);
	});
});

describe('when the match needs the player', () => {
	it.each([
		['invalid', "This match wasn't recorded"],
		['duplicate', 'This match is already recorded']
	] as const)('never says a refused match (%s) was sent', async (kind, title) => {
		const { outbox } = await toQueued();
		outbox.setOnline(true);
		await outbox.answer(refused(kind));
		await expect.element(h1(title)).toBeVisible();
		await expect
			.element(text('It is still saved on this device. See what to do at the top of the page.'))
			.toBeVisible();
		await gone(NO_CONNECTION);
		expect(page.getByRole('heading', { name: 'Match sent' }).elements()).toHaveLength(0);
		expect(seeTheMatch().elements()).toHaveLength(0);
		expectNotLive(title);
	});

	it('asks for the same-teams answer, then follows the match once it is given', async () => {
		const { outbox, id } = await toQueued();
		outbox.setOnline(true);
		await outbox.answer(ask());
		await expect.element(h1("This match isn't sent yet")).toBeVisible();
		await expect
			.element(text('Did you play these teams again? Answer at the top of the page.'))
			.toBeVisible();
		expect(page.getByRole('heading', { name: 'Match sent' }).elements()).toHaveLength(0);

		await outbox.queue.playedAgain(id(), [RECORDED]);
		await expect.element(h1(SAVED)).toBeVisible();
		await outbox.answer(sentMatch);
		await expect.element(h1('Match sent')).toBeVisible();
	});

	it('says the match was not sent once the earlier ones are voided', async () => {
		const { outbox, id } = await toQueued();
		outbox.setOnline(true);
		await outbox.answer(ask());
		await expect.element(h1("This match isn't sent yet")).toBeVisible();
		await outbox.queue.stillThere(id(), [RECORDED], [], true);
		await expect.element(h1("This match wasn't sent")).toBeVisible();
		await expect.element(text('Choose what to do at the top of the page.')).toBeVisible();
	});
});

describe('when the match is no longer in the queue', () => {
	async function claimsNothing() {
		await expect.element(h1('Check your matches')).toBeVisible();
		await expect
			.element(text('This match is no longer waiting here. Your matches show what OPEN has.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See your matches' }))
			.toHaveAttribute('href', '/matches');
		expect(page.getByRole('heading', { name: 'Match sent' }).elements()).toHaveLength(0);
		await gone(NO_CONNECTION);
		expect(seeTheMatch().elements()).toHaveLength(0);
	}

	it('does not call a deleted match sent', async () => {
		const { outbox, id } = await toQueued();
		await outbox.queue.remove(id());
		await claimsNothing();
	});

	it('claims nothing after a sign out deletes it', async () => {
		const { outbox } = await toQueued();
		await outbox.queue.forget();
		await claimsNothing();
	});

	it('claims nothing for another account, and follows again for its own', async () => {
		const { outbox } = await toQueued();
		await outbox.queue.setAccount('other@example.com');
		await claimsNothing();
		await outbox.queue.setAccount('player@example.com');
		await expect.element(h1(SAVED)).toBeVisible();
	});

	it('forgets that it was sent once another account is shown', async () => {
		const { outbox } = await toQueued();
		outbox.setOnline(true);
		await outbox.answer(sentMatch);
		await expect.element(h1('Match sent')).toBeVisible();
		await outbox.queue.setAccount('other@example.com');
		await claimsNothing();
	});
});
