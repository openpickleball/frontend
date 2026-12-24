/** Sending in Simple view (frontend#761): the words, the endings, offline, failures. */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the layout checks need the app styles
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, todayLocal, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { DUPLICATE_MESSAGE } from '#lib/features/record-match/index.js';
import { longDayLabel } from './simple-record.js';
import { depth, fakePage } from './simple-record-history.svelte.js';
import {
	ME,
	RECORDED,
	button,
	fullDraft,
	group,
	h1,
	nameOf,
	openRecord,
	recorded
} from './simple-record-testing.js';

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

const error = (kind: AppError['kind'], status: number, extra: Partial<AppError> = {}) =>
	new AppError({ kind, status, code: kind, message: 'Refused.', fields: {}, ...extra });

async function toAsk(options: Parameters<typeof openRecord>[0] = {}) {
	const opened = await openRecord({ draft: fullDraft(), ...options });
	await button('Check the match').click();
	await expect.element(h1('Send this match?')).toBeVisible();
	return opened;
}

describe('Send this match?', () => {
	it('says the whole match in words, Yes above No', async () => {
		await toAsk();
		const words = page.getByTestId('record-ask');
		for (const line of [
			`${longDayLabel(todayLocal())}.`,
			'Doubles, games to 11, side-out scoring, win by 2.',
			`Your team: You and ${nameOf('oren')}`,
			`Other team: ${nameOf('bea')} and ${nameOf('kit')}`,
			'Game 1: your team 11, other team 7',
			'Game 2: your team 11, other team 9',
			'Your team won, 2 games to 0.'
		]) {
			await expect.element(words.getByText(line, { exact: true })).toBeVisible();
		}
		await expect
			.element(
				page.getByText(
					`${nameOf('bea')} and ${nameOf('kit')}, on the other team, will be asked to check the score.`
				)
			)
			.toBeVisible();
		const yes = button('Yes, send the match').element().getBoundingClientRect();
		const no = button('No, change something first').element().getBoundingClientRect();
		expect(yes.bottom).toBeLessThanOrEqual(no.top);
	});

	it('records the match, clears the draft and ends on Match sent in place of the step', async () => {
		const { submit, onrecorded, drafts } = await toAsk({ answers: [recorded()] });
		const entries = depth();
		await button('Yes, send the match').click();
		await expect.element(h1('Match sent')).toBeVisible();
		expect(onrecorded).toHaveBeenCalledWith(recorded());
		expect(submit).toHaveBeenCalledOnce();
		expect(submit.mock.calls[0][1]).toBe(ME);
		expect(drafts.items.size).toBe(0);
		expect(depth()).toBe(entries);
		expect(fakePage.state.simpleRecord).toEqual({ step: 'sent', code: RECORDED });
		await expect
			.element(page.getByText('The other team will be asked to check the score.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See the match' }))
			.toHaveAttribute('href', `/matches/${RECORDED}`);
	});

	it('keeps the match on the device with no connection, and never says Match sent', async () => {
		const opened = await openRecord({ draft: fullDraft() });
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
		await expect.element(h1('Match saved on this device')).toBeVisible();
		expect(opened.onqueued).toHaveBeenCalledOnce();
		expect(opened.onrecorded).not.toHaveBeenCalled();
		expect(opened.drafts.items.size).toBe(0);
		expect(fakePage.state.simpleRecord).toMatchObject({ step: 'queued' });
		await expect
			.element(page.getByText(/no connection/))
			.toHaveTextContent(
				"There is no connection right now. We'll send the match when this device is back online."
			);
		expect(page.getByText('Match sent', { exact: true }).elements()).toHaveLength(0);
	});

	it('shows a duplicate with its message and the match', async () => {
		const earlier = buildCode('match', 'MAT6666EEEE') as MatchCode;
		const opened = await openRecord({ draft: fullDraft() });
		opened.submit.mockRejectedValueOnce(
			error('duplicate', 409, { code: 'duplicate_match', existingCode: earlier })
		);
		await button('Check the match').click();
		await button('Yes, send the match').click();
		const shown = page.getByText(DUPLICATE_MESSAGE);
		await expect.element(shown).toBeVisible();
		await expect.element(page.getByTestId('record-problem')).toHaveFocus();
		await expect.element(h1('Send this match?')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See the match' }))
			.toHaveAttribute('href', `/matches/${earlier}`);
	});

	it('goes back to the form with a 422 at its field and focus on it', async () => {
		const opened = await openRecord({ draft: fullDraft() });
		opened.submit.mockRejectedValueOnce(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'invalid',
				message: 'Invalid.',
				fields: { 'games.1': ['Game 2 is not a finished game.'] }
			})
		);
		await button('Check the match').click();
		await button('Yes, send the match').click();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect.element(group('Game 2').getByText('Game 2 is not a finished game.')).toBeVisible();
		await expect.element(group('Game 2').getByRole('textbox', { name: 'Your team' })).toHaveFocus();
		expect(fakePage.state.simpleRecord).toBeUndefined();
	});

	it('sends once while busy, saying Sending…', async () => {
		let answer: (value: ReturnType<typeof recorded>) => void = () => {};
		const opened = await openRecord({ draft: fullDraft() });
		opened.submit.mockImplementationOnce(() => new Promise((done) => (answer = done)));
		await button('Check the match').click();
		await button('Yes, send the match').click();
		const busy = button('Sending…');
		await expect.element(busy).toHaveAttribute('aria-disabled', 'true');
		busy.element().dispatchEvent(new MouseEvent('click', { bubbles: true }));
		answer(recorded());
		await expect.element(h1('Match sent')).toBeVisible();
		expect(opened.submit).toHaveBeenCalledOnce();
	});

	it('shows nothing for an answer that lands after the page closed', async () => {
		let answer: (value: ReturnType<typeof recorded>) => void = () => {};
		const opened = await openRecord({ draft: fullDraft() });
		opened.submit.mockImplementationOnce(() => new Promise((done) => (answer = done)));
		await button('Check the match').click();
		await button('Yes, send the match').click();
		opened.screen.unmount();
		answer(recorded());
		await new Promise((done) => setTimeout(done, 50));
		// The page still hears of it (simple-record-leave), but no ending shows.
		expect(page.getByRole('heading', { name: 'Match sent' }).elements()).toHaveLength(0);
	});
});
