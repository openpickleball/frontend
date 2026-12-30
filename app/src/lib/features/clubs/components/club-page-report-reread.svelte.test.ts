/**
 * "Report this club" while the page reads the same club again (frontend#1017). The new read gives a
 * new club object with the same code, which closed the dialog and dropped the answer that was out.
 * Made-up clubs only.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import ClubPage from './club-page.svelte';
import { deferred, noMatches, noRankings, offline } from './clubs-testing.js';
import ReportClub from './report-club.svelte';

vi.mock('#lib/features/auth/index.js', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/features/auth/index.js')>();
	return {
		...real,
		watchSameAccount: () => ({ ...real.watchSameAccount(), stillSameAccount: async () => true })
	};
});
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	reportClub: vi.fn(),
	setHomeClub: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
const report = vi.mocked(services.reportClub);
const setHomeClub = vi.mocked(services.setHomeClub);

const CLUB: services.ClubPageData = {
	club: 'C-TEST-0001',
	name: 'Osier Lane Club',
	city: 'Fenwater',
	region: 'North Fen',
	picture: null,
	taken_down: false,
	member_count: 12,
	is_member: true
};
const OTHER: services.ClubPageData = { ...CLUB, club: 'C-TEST-0002', name: 'Alder Court' };
const CREATED = { club: CLUB.club, reason: 'offensive_name' as const, created_at: 'x' };
type Created = Awaited<ReturnType<typeof services.reportClub>>;

const openButton = () => page.getByRole('button', { name: 'Report this club' });
const dialog = () => page.getByRole('dialog', { name: 'Report this club' });
const reason = () => dialog().getByRole('radio', { name: 'Its name is offensive' });
const sendButton = () => dialog().getByRole('button', { name: 'Send report' });
const thanks = () => page.getByText('You reported this club. OPEN Moderators will review it.');

async function pickReason() {
	await openButton().click();
	await reason().click();
	await expect.element(reason()).toBeChecked();
}

/** The dialog is open, not on its way out, with the picked reason and focus in it. */
async function expectAsLeft() {
	await expect.element(dialog()).toHaveAttribute('data-state', 'open');
	await expect.element(reason()).toBeChecked();
	expect(dialog().element().contains(document.activeElement)).toBe(true);
}

let account = 0;
beforeEach(() => {
	vi.resetAllMocks();
	// A new account for each test: a report's answer is kept for the visit.
	session.apply({ status: 'signed_in', email: `player${++account}@example.com` });
	session.clubs = [];
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

describe('while the page reads the club again after Set as home club', () => {
	/** Opens the page and presses Set as home club. `land` answers it, then waits for the new read. */
	async function pressSetHome() {
		let home = false;
		let reads = 0;
		const answer = deferred<void>();
		setHomeClub.mockImplementation(async (code) => {
			await answer.promise;
			home = true;
			return { code: code!, name: CLUB.name };
		});
		await render(ClubPage, {
			code: CLUB.club,
			members: async () => ({ items: [], count: 0 }),
			rankings: noRankings,
			matches: noMatches,
			deps: {
				// The new read has one more member, so the page shows when it is here.
				fetchClub: async () => ({ ...CLUB, member_count: 12 + reads++ }),
				settledClubs: async () => {},
				ownCode: async () => 'P-MADE-UP',
				fetchSettings: async () => null,
				myClubs: async () => [{ ...CLUB, home_club: home }]
			}
		});
		await page.getByRole('button', { name: `Set as home club (${CLUB.name})` }).click();
		await vi.waitFor(() => expect(setHomeClub).toHaveBeenCalledOnce());
		return async () => {
			answer.resolve();
			// By test id and text, because the page behind an open dialog is hidden from roles.
			await expect
				.element(page.getByTestId('membership-status'))
				.toHaveTextContent(`${CLUB.name} is your home club.`);
			await expect.element(page.getByText('13 members', { exact: true })).toBeInTheDocument();
		};
	}

	it('keeps the dialog open, with the reason picked and focus in it', async () => {
		const land = await pressSetHome();
		await pickReason();
		await land();
		await expectAsLeft();
	});

	it('still gives thanks for a report that was out', async () => {
		const sent = deferred<Created>();
		report.mockReturnValue(sent.promise);
		const land = await pressSetHome();
		await pickReason();
		await sendButton().click();
		await land();
		sent.resolve(CREATED);
		await expect.element(thanks()).toBeVisible();
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(toast).toHaveBeenCalledExactlyOnceWith('Report sent to OPEN Moderators.');
		expect(report.mock.calls).toEqual([[CLUB.club, 'offensive_name']]);
	});

	it('still shows why a report that was out failed', async () => {
		const sent = deferred<Created>();
		report.mockReturnValue(sent.promise);
		const land = await pressSetHome();
		await pickReason();
		await sendButton().click();
		await land();
		sent.reject(offline());
		await expect
			.element(dialog().getByRole('alert'))
			.toHaveTextContent('This needs a connection. Check it, then try again.');
		await expect.element(reason()).toBeChecked();
		await expect.element(sendButton()).toHaveAttribute('aria-disabled', 'false');
	});
});

it('keeps the dialog open for the same club after a join or a leave', async () => {
	const before: services.ClubPageData = { ...CLUB, is_member: false };
	// The name shows in the dialog, so it says when the new object is here.
	const after: services.ClubPageData = { ...CLUB, name: 'Osier Lane Club West' };
	const screen = await render(ReportClub, { club: before });
	await pickReason();
	await screen.rerender({ club: after });
	await expect.element(dialog()).toMatchTextContent(after.name);
	await expectAsLeft();
});

describe('for another club', () => {
	it('closes the dialog', async () => {
		const screen = await render(ReportClub, { club: CLUB });
		await pickReason();
		await screen.rerender({ club: OTHER });
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toBeVisible();
	});

	it('drops the answer that was out', async () => {
		const sent = deferred<Created>();
		report.mockReturnValue(sent.promise);
		const screen = await render(ReportClub, { club: CLUB });
		await pickReason();
		await sendButton().click();
		await screen.rerender({ club: OTHER });
		await expect.element(dialog()).not.toBeInTheDocument();
		sent.resolve(CREATED);
		// The answer is kept for the club it was sent about, so going back shows when it is here.
		await screen.rerender({ club: CLUB });
		await expect.element(thanks()).toBeVisible();
		await screen.rerender({ club: OTHER });
		await expect.element(openButton()).toBeVisible();
		expect(toast).not.toHaveBeenCalled();
	});
});
