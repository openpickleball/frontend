/**
 * "Report this organizer" while the page gets a new copy of the same match (frontend#1017). A list
 * that answers late puts one in the cache, which closed the dialog and dropped the answer that was
 * out. Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { TAMSIN, viewerMatch } from '../testing.js';
import MatchView from './match-view.svelte';

const report = vi.hoisted(() => vi.fn());
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findHold: vi.fn(),
	getMatch: vi.fn()
}));
vi.mock('#lib/features/organizer-reports/services.js', async (importOriginal) => ({
	...(await importOriginal<object>()),
	reportOrganizer: report
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const mocked = vi.mocked(services);

const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: 'O-TEST-0001' };
const MATCH = viewerMatch({ a: true, decision: 'confirm' }, { event: EVENT });

const openButton = () => page.getByRole('button', { name: 'Report this organizer' });
const dialog = () => page.getByRole('dialog', { name: "Report this event's organizer" });
const reason = () => dialog().getByRole('radio', { name: 'It ignores disputes' });

/** Opens the match and its report, and picks a reason. */
async function openReport() {
	await render(MatchView, { code: MATCH.code });
	await openButton().click();
	await reason().click();
	await expect.element(reason()).toBeChecked();
}

/** A list answers with the same match. Its new date shows when the page has the new copy. */
async function readAgain() {
	matchCache.rememberAll([{ ...MATCH, playedOn: '2026-11-13' }]);
	await vi.waitFor(() =>
		expect(document.getElementById('match-title')?.textContent).toContain('Fri 13 Nov')
	);
}

let account = 0;
beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	matchCache.setOwnerSource(() => myCode.code);
	// A new account for each test: a report's answer is kept for the visit.
	session.apply({ status: 'signed_in', email: `player${++account}@example.com` });
	session.organizers = [];
	myCode.code = TAMSIN;
	myCode.status = 'ready';
	mocked.findHold.mockResolvedValue(null);
	mocked.getMatch.mockResolvedValue(MATCH);
});
afterEach(async () => {
	await cleanup();
	session.reset();
	myCode.reset();
});

it('keeps the dialog open, with the reason picked and focus in it', async () => {
	await openReport();
	await readAgain();
	await expect.element(dialog()).toHaveAttribute('data-state', 'open');
	await expect.element(reason()).toBeChecked();
	expect(dialog().element().contains(document.activeElement)).toBe(true);
});

it('still gives thanks for a report that was out', async () => {
	let answer!: (created: object) => void;
	report.mockReturnValue(new Promise((resolve) => (answer = resolve)));
	await openReport();
	await dialog().getByRole('button', { name: 'Send report' }).click();
	await readAgain();
	answer({ organizer: EVENT.organizer, reason: 'ignores_disputes', created_at: 'x' });
	await expect
		.element(page.getByText("You reported this event's organizer. OPEN Moderators will review it."))
		.toBeVisible();
	await expect.element(dialog()).not.toBeInTheDocument();
	expect(toast).toHaveBeenCalledExactlyOnceWith('Report sent to OPEN Moderators.');
});
