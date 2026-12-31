/**
 * `/organizer`, named Organize, for each role (frontend#518): an organizer member has the Events
 * part, a club admin has no Event, dispute or hold read. One list that could not be read says so,
 * and never takes the other role's part away. Made-up names only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import Page from './+page.svelte';

/** The four lists of the Events part. */
const lists = vi.hoisted(() => {
	const none = () => vi.fn(async () => ({ items: [], count: 0 }));
	return { events: none(), disputes: none(), voids: none(), holds: none() };
});

vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(async () => {}), goto: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	loadAccountState: vi.fn(async () => {})
}));
vi.mock('#lib/features/organizer/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listOrganizerEvents: lists.events
}));
vi.mock('#lib/features/matches/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listOrganizerDisputes: lists.disputes,
	listOrganizerVoidDisputes: lists.voids,
	listOrganizerHolds: lists.holds
}));

const MEMBERSHIP = {
	organizer: 'G-TEST-0001',
	name: 'Test Paddle League',
	role: 'admin' as const,
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const CLUB = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: 'Fenwater', region: '' };
const ORGANIZERS_ERROR = "We couldn't load your organizers.";

const TERMS_FIRST = 'Accept the updated terms at the top of the page, then try again.';

const reads = () => Object.values(lists).map((read) => read.mock.calls.length);
const show = () => render(Page, { data: { page: 1 }, params: {} } as never);
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.clearAllMocks();
	session.apply({ status: 'signed_in', email: 'organizer@example.com' });
	session.mfaEnrolled = true;
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as NonNullable<typeof myCode.code>;
});
afterEach(() => {
	session.reset();
	myCode.reset();
});

describe('Organize', () => {
	it('has the Events part for an organizer member', async () => {
		session.organizers = [MEMBERSHIP];
		session.clubs = [];
		const screen = await show();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Organize' })).toBeVisible();
		const headings = () => screen.getByRole('heading', { level: 2 }).elements();
		await expect
			.poll(() => headings().map((h) => h.textContent))
			.toEqual(expect.arrayContaining(['Events', 'Disputes to settle', 'Your organizers']));
		expect(headings()[0].textContent).toBe('Events');
		const titles = headings().map((h) => h.textContent);
		expect(titles.indexOf('Clubs')).toBeGreaterThan(titles.indexOf('Your organizers'));
		await expect
			.element(
				screen.getByRole('region', { name: 'Events' }).getByRole('button', { name: 'New Event' })
			)
			.toBeVisible();
		await expect.poll(reads).toEqual([1, 1, 1, 1]);
	});

	it('has no Events part and asks for none of it for a club admin', async () => {
		session.organizers = [];
		session.clubs = [CLUB];
		const screen = await show();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Organize' })).toBeVisible();
		await settled();
		for (const name of ['Events', 'Disputes to settle', 'Your organizers']) {
			expect(screen.getByRole('heading', { name }).elements(), name).toHaveLength(0);
		}
		expect(reads()).toEqual([0, 0, 0, 0]);
		expect(invalidateAll).not.toHaveBeenCalled();
		await expect
			.element(screen.getByRole('link', { name: /^Osier Lane Club/ }))
			.toHaveAttribute('href', '/clubs/C-TEST-0001/manage');
	});

	it('keeps the Events part when only the clubs could not be read', async () => {
		session.organizers = [MEMBERSHIP];
		session.clubsFailed = true;
		const screen = await show();
		await expect.element(screen.getByRole('button', { name: 'New Event' })).toBeVisible();
		const clubs = screen.getByRole('region', { name: 'Clubs' });
		await expect.element(clubs.getByText("We couldn't load your clubs.")).toBeVisible();
		expect(clubs.getByText('No clubs yet').elements()).toHaveLength(0);
	});
});

describe('when only the memberships could not be read', () => {
	beforeEach(() => {
		session.organizers = [];
		session.organizersFailed = true;
		session.clubs = [CLUB];
	});

	it('says so in the Events part, and asks for no Event', async () => {
		const screen = await show();
		const events = screen.getByRole('region', { name: 'Events' });
		await expect.element(events.getByText(ORGANIZERS_ERROR)).toBeVisible();
		expect(reads()).toEqual([0, 0, 0, 0]);
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('reads them again with Try again, one read at a time, and keeps focus on the page', async () => {
		let answer = () => {};
		vi.mocked(loadAccountState).mockImplementation(
			() =>
				new Promise((resolve) => {
					answer = () => {
						session.organizers = [MEMBERSHIP];
						session.organizersFailed = false;
						resolve();
					};
				})
		);
		const screen = await show();
		const again = screen.getByRole('button', { name: 'Try again' });
		await again.click();
		(again.element() as HTMLElement).click();
		expect(loadAccountState).toHaveBeenCalledOnce();
		answer();
		await expect.element(screen.getByRole('button', { name: 'New Event' })).toBeVisible();
		expect(document.activeElement).not.toBe(document.body);
	});

	it('names the updated terms when their hold is why', async () => {
		session.organizers = null;
		session.organizersFailed = false;
		session.organizersHeld = true;
		const screen = await show();
		await expect
			.element(screen.getByRole('region', { name: 'Events' }).getByText(TERMS_FIRST))
			.toBeVisible();
	});
});

describe('when a role goes', () => {
	it('stays while the other role is there', async () => {
		session.organizers = [MEMBERSHIP];
		session.clubs = [CLUB];
		await show();
		session.organizers = [];
		await settled();
		session.organizers = [MEMBERSHIP];
		session.clubs = [];
		await settled();
		expect(invalidateAll).not.toHaveBeenCalled();
	});

	it('takes the page away once, after the last one', async () => {
		session.organizers = [];
		session.clubs = [CLUB];
		await show();
		session.clubs = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		session.clubs = [];
		session.organizers = [];
		await settled();
		expect(invalidateAll).toHaveBeenCalledOnce();
	});

	it('waits for the list that is not known yet', async () => {
		session.organizers = [];
		session.clubs = null;
		await show();
		await settled();
		expect(invalidateAll).not.toHaveBeenCalled();
		session.clubs = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});

	it('stays while the clubs are unknown after a failed read', async () => {
		session.organizers = [];
		session.clubsFailed = true;
		const screen = await show();
		const clubs = screen.getByRole('region', { name: 'Clubs' });
		await expect.element(clubs.getByRole('button', { name: 'Try again' })).toBeVisible();
		await settled();
		expect(invalidateAll).not.toHaveBeenCalled();
		// A read that finds none is the loss.
		session.clubsFailed = false;
		session.clubs = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});

	it('runs the load when the hold keeps the other list unknown, which then says why', async () => {
		session.organizers = [];
		session.clubs = null;
		session.clubsHeld = true;
		await show();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});
