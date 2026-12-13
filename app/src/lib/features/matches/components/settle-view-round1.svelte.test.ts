/**
 * Review round 1 on the correction page:
 * - After a correction, or a 409, the old match's cached copy is not left `disputed`.
 * - A member without two-factor is told to set it up, not that the dispute may be settled.
 * - An answer that lands after the member left the page sends them nowhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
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
	findOrganizerVoidDispute: vi.fn()
}));
const find = vi.mocked(services.findOrganizerDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });

beforeEach(() => {
	vi.resetAllMocks();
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

async function save(settle: typeof correctDisputedMatch) {
	await render(SettleView, { code: MATCH.code, settle });
	await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
	await page.getByRole('button', { name: 'Save the correction' }).click();
}

describe('SettleView, round 1', () => {
	it('leaves no disputed copy of the old match after a correction', async () => {
		const corrected = sampleMatch({
			code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode,
			status: 'confirmed',
			event: EVENT
		});
		await save(vi.fn().mockResolvedValue({ match: corrected }));
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/organizer'));
		expect(matchCache.get(MATCH.code)?.status ?? 'gone').not.toBe('disputed');
	});

	it('leaves no disputed copy of the old match after a 409', async () => {
		find.mockImplementationOnce(async () => {
			matchCache.remember(MATCH);
			return MATCH;
		});
		find.mockResolvedValue(null);
		await save(
			vi.fn().mockRejectedValue(
				new AppError({
					kind: 'conflict',
					status: 409,
					code: 'conflict',
					message: 'x',
					fields: {}
				})
			)
		);
		await expect
			.element(page.getByText('This match is no longer disputed, so there is nothing to settle.'))
			.toBeVisible();
		expect(matchCache.get(MATCH.code)?.status ?? 'gone').not.toBe('disputed');
	});

	it('tells a member without two-factor to set it up', async () => {
		session.mfaEnrolled = false;
		await render(SettleView, { code: MATCH.code, settle: vi.fn() });
		await expect
			.element(page.getByText('You need two-factor sign-in to settle disputes.'))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		await expect.element(page.getByText(/may have been settled already/)).not.toBeInTheDocument();
	});

	it('sends the member nowhere when the answer lands after they left', async () => {
		let answer: (value: SubmitResult) => void = () => {};
		const settle = vi.fn(() => new Promise<SubmitResult>((done) => (answer = done)));
		const screen = await render(SettleView, { code: MATCH.code, settle });
		await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect.element(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
		screen.unmount();
		answer({ match: sampleMatch({ status: 'confirmed', event: EVENT }) });
		await new Promise((done) => setTimeout(done, 100));
		expect(goto).not.toHaveBeenCalled();
	});
});
