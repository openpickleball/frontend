/**
 * Member A sends a settle (a correction, or confirm or void) and signs out while it is in flight,
 * and account B signs in before the answer lands. A's answer must not reach B: no cache write
 * into B's cache, no toast and no navigation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import type { SubmitResult, correctDisputedMatch } from '#lib/features/record-match/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { BEA, KIT, sampleMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';
import SettleView from './settle-view.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerDispute: vi.fn(),
	findOrganizerVoidDispute: vi.fn(),
	resolveDispute: vi.fn()
}));
const mocked = vi.mocked(services);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

const ORGANIZER = 'O-TEST-0001';
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: ORGANIZER };
const MATCH = sampleMatch({ status: 'disputed', event: EVENT });
const CORRECTED = sampleMatch({
	code: buildCode('match', 'X4NC2GHJ9VQ') as MatchCode,
	status: 'confirmed',
	event: EVENT
});
const membership = {
	organizer: ORGANIZER,
	name: 'Test Paddle League',
	role: 'match_manager' as const,
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() =>
		session.email && myCode.code ? `${session.email}|${myCode.code}` : null
	);
	session.apply({ status: 'signed_in', email: 'a@example.com' });
	session.organizers = [membership];
	session.mfaEnrolled = true;
	myCode.code = KIT;
	myCode.status = 'ready';
	mocked.findOrganizerDispute.mockImplementation(async () =>
		services.mayListOrganizerDisputes() ? MATCH : null
	);
});
afterEach(() => session.reset());

/** Account A goes, and B comes in, as a sign-out and a new sign-in would leave it. */
function switchAccount() {
	session.apply({ status: 'signed_out' });
	session.apply({ status: 'signed_in', email: 'b@example.com' });
	session.organizers = [membership];
	session.mfaEnrolled = true;
	myCode.code = BEA;
}

describe('a settle answer after the account changed', () => {
	it("keeps A's correction out of B's cache and shows B no toast", async () => {
		let answer: (value: SubmitResult) => void = () => {};
		const settle: typeof correctDisputedMatch = () =>
			new Promise<SubmitResult>((done) => (answer = done));
		await render(SettleView, { code: MATCH.code, settle });
		await page.getByRole('textbox', { name: 'Reason' }).fill('Checked the sheet.');
		await page.getByRole('button', { name: 'Save the correction' }).click();
		await expect.element(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
		switchAccount();
		answer({ match: CORRECTED });
		await new Promise((done) => setTimeout(done, 100));
		expect(matchCache.get(CORRECTED.code)).toBeUndefined();
		expect(toast).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
	});

	it("shows B no toast and goes nowhere for A's confirm or void", async () => {
		let answer: (value: Match) => void = () => {};
		mocked.resolveDispute.mockReturnValue(new Promise<Match>((done) => (answer = done)));
		await render(SettleSection, { code: MATCH.code, onconflict: () => {} });
		await page.getByRole('button', { name: 'Confirm or void' }).click();
		const dialog = page.getByRole('dialog', { name: 'Settle this dispute' });
		await dialog.getByRole('radio', { name: /Confirm the score/ }).click();
		await dialog.getByRole('textbox', { name: 'Reason' }).fill('Checked.');
		await dialog.getByRole('button', { name: 'Settle the dispute' }).click();
		await expect.element(dialog.getByRole('button', { name: 'Sending…' })).toBeVisible();
		switchAccount();
		answer({ ...MATCH, status: 'confirmed' });
		await new Promise((done) => setTimeout(done, 100));
		expect(toast).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
	});
});
