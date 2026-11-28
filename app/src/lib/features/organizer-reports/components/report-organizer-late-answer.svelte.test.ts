/**
 * Review round 2: after A to B to A, the dialog for A can be open again while the first send from
 * A is still out. Two defects:
 *
 * 1. When that first send answers, its final answer for A unmounts the open dialog, but the send
 *    is no longer the latest, so nothing closed it or moved focus: focus fell to the body.
 * 2. With a second send from A out too, the first 201 stored "sent" and the second's 409 then
 *    replaced it with "exists".
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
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
const SENT = "You reported this event's organizer. OPEN Moderators will review it.";

const openButton = () => page.getByRole('button', { name: 'Report this organizer' });
const dialog = () => page.getByRole('dialog', { name: "Report this event's organizer" });

/** A report call that answers when the test says so. */
function slowReport() {
	let answer: (value: typeof created) => void = () => {};
	let refuse: (cause: unknown) => void = () => {};
	report.mockReturnValueOnce(
		new Promise((resolve, reject) => {
			answer = resolve;
			refuse = reject;
		})
	);
	return { answer: (value: typeof created) => answer(value), refuse: (c: unknown) => refuse(c) };
}

/** Send from A, go to B and back to A, and open the dialog again. */
async function sendThenComeBack() {
	const first = slowReport();
	const screen = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH_A });
	await openButton().click();
	await page.getByRole('radio', { name: 'It ignores disputes' }).click();
	await page.getByRole('button', { name: 'Send report' }).click();
	await screen.rerender({ event: EVENT, matchCode: MATCH_B });
	await screen.rerender({ event: EVENT, matchCode: MATCH_A });
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
	return first;
}

beforeEach(() => {
	vi.resetAllMocks();
	forgetReports();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

it('closes the reopened dialog and moves focus to the text when an earlier send from this match answers', async () => {
	const first = await sendThenComeBack();
	first.answer(created);
	await expect.element(dialog()).not.toBeInTheDocument();
	const text = page.getByText(SENT);
	await expect.element(text).toBeVisible();
	await expect.element(text).toHaveFocus();
	// The dialog let go of the page: no scroll lock and no blocked pointer. bits-ui gives the
	// pointer back at once and lifts the scroll lock on a short timer (24 ms), so wait for that.
	await expect.poll(() => document.body.style.overflow, { timeout: 1000 }).not.toBe('hidden');
	expect(document.body.style.pointerEvents).not.toBe('none');
});

it('keeps "sent" when a later send from the same match answers 409', async () => {
	const first = await sendThenComeBack();
	const second = slowReport();
	await page.getByRole('radio', { name: 'Something else' }).click();
	await page.getByRole('button', { name: 'Send report' }).click();
	expect(report).toHaveBeenCalledTimes(2);

	first.answer(created);
	await expect.element(page.getByText(SENT)).toBeVisible();
	second.refuse(
		new AppError({ kind: 'conflict', status: 409, code: 'conflict', message: 'x', fields: {} })
	);
	await new Promise((done) => setTimeout(done, 50));
	await expect.element(page.getByText(SENT)).toBeVisible();
	await expect
		.element(page.getByText(/You already have an open report on this organizer/))
		.not.toBeInTheDocument();
});
