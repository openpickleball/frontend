/**
 * A correction's answer that lands after the member left the page still updates the cache and
 * says the correction was saved. Only the navigation and any focus or view change are skipped.
 * A late 409 still drops the old match's cached copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import type { SubmitResult, correctDisputedMatch } from '#lib/features/record-match/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	standingAfterSettle: vi.fn()
}));
const find = vi.mocked(services.findOrganizerDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const CORRECTED = sampleMatch({
	code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode,
	status: 'confirmed',
	event: EVENT
});

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(services.standingAfterSettle).mockResolvedValue('counts');
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	myCode.code = KIT;
	myCode.status = 'ready';
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: EVENT.organizer,
			name: 'Test Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
	find.mockImplementation(async () => {
		if (!services.mayListOrganizerDisputes()) return null;
		matchCache.remember(MATCH);
		return MATCH;
	});
});
afterEach(() => session.reset());

/** Send a correction whose answer the test gives by hand, then leave the page. */
async function sendThenLeave() {
	let answer: (value: SubmitResult) => void = () => {};
	let refuse: (cause: unknown) => void = () => {};
	const settle: typeof correctDisputedMatch = () =>
		new Promise<SubmitResult>((done, fail) => {
			answer = done;
			refuse = fail;
		});
	const screen = await render(SettleView, { code: MATCH.code, settle });
	await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect.element(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
	screen.unmount();
	return { answer, refuse };
}

describe('SettleView answer after leaving', () => {
	it('still caches the correction, drops the old copy and says so, but goes nowhere', async () => {
		const { answer } = await sendThenLeave();
		answer({ match: CORRECTED });
		await vi.waitFor(() =>
			expect(toast).toHaveBeenCalledWith('Correction saved. The corrected match counts.')
		);
		expect(matchCache.get(MATCH.code)).toBeUndefined();
		expect(matchCache.get(CORRECTED.code)?.status).toBe('confirmed');
		expect(goto).not.toHaveBeenCalled();
	});

	it('still drops the old copy on a 409', async () => {
		const { refuse } = await sendThenLeave();
		refuse(
			new AppError({ kind: 'conflict', status: 409, code: 'conflict', message: 'x', fields: {} })
		);
		await vi.waitFor(() => expect(matchCache.get(MATCH.code)).toBeUndefined());
		expect(goto).not.toHaveBeenCalled();
	});
});
