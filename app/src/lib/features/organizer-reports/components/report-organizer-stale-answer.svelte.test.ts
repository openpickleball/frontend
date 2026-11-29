/**
 * Review round 1, finding 1: the match page reuses this component across matches. A report sent
 * from match A whose answer lands after the player went to match B and back to A was taken as
 * current: it showed the toast and left a stale flag that, on match B, sent focus to a text that
 * isn't there when the dialog closed, instead of back to "Report this organizer".
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { forgetReports } from '../state.svelte.js';
import ReportOrganizer from './report-organizer.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	reportOrganizer: vi.fn()
}));
const report = vi.mocked(services.reportOrganizer);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const MATCH_A = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const MATCH_B = buildCode('match', 'H2ZA6TQN4CJ') as MatchCode;
const EVENT = { name: 'Test Winter League', organizer: 'G-TEST-0001' };
const created = {
	organizer: 'G-TEST-0001',
	reason: 'ignores_disputes' as const,
	created_at: '2026-11-28T12:00:00Z'
};

const openButton = () => page.getByRole('button', { name: 'Report this organizer' });
const dialog = () => page.getByRole('dialog', { name: "Report this event's organizer" });

beforeEach(() => {
	vi.resetAllMocks();
	forgetReports();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

it('treats an answer that lands after A to B to A as stale, and Cancel on B still returns focus to the button', async () => {
	let answer: (value: typeof created) => void = () => {};
	report.mockReturnValue(new Promise((resolve) => (answer = resolve)));
	const screen = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH_A });
	await openButton().click();
	await page.getByRole('radio', { name: 'It ignores disputes' }).click();
	await page.getByRole('button', { name: 'Send report' }).click();
	expect(report).toHaveBeenCalledOnce();

	await screen.rerender({ event: EVENT, matchCode: MATCH_B });
	await expect.element(openButton()).toBeVisible();
	await screen.rerender({ event: EVENT, matchCode: MATCH_A });
	await expect.element(openButton()).toBeVisible();

	answer(created);
	// The answer is still kept for the match it was sent from.
	await expect
		.element(page.getByText("You reported this event's organizer. OPEN Moderators will review it."))
		.toBeVisible();
	// But it belongs to a send the page left, so it says nothing more.
	expect(toast).not.toHaveBeenCalled();

	await screen.rerender({ event: EVENT, matchCode: MATCH_B });
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect.element(dialog()).not.toBeInTheDocument();
	await expect.element(openButton()).toHaveFocus();
});
