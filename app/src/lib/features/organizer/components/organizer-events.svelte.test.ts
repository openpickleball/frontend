import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import type { OrganizerEvent } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { DELETE_PROTECTED, LIST_EMPTY_TITLE, LIST_ERROR, waitingForVerification } from '../copy.js';
import OrganizerEvents from './organizer-events.svelte';
import YourOrganizers from './your-organizers.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerEvents: vi.fn(),
	deleteOrganizerEvent: vi.fn(),
	listClubGrants: vi.fn()
}));
const mocked = vi.mocked(services);

const LARKSPUR: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const THISTLE: OrganizerMembership = {
	...LARKSPUR,
	organizer: 'G-WN3P-8TQX',
	name: 'Thistle Bay Social',
	verified: false,
	verification_requested: true
};

/** What Events says, in the place of New Event, when no organizer is verified or has a request. */
const NO_EVENTS_YET =
	"You can't create Events yet. OPEN has to verify one of your organizers first. They are listed under Your organizers on this page.";

function event(overrides: Partial<OrganizerEvent> = {}): OrganizerEvent {
	return {
		code: 'E-SEED-0001',
		name: 'Larkspur Winter League',
		kind: 'league',
		organizer: LARKSPUR.organizer,
		club: null,
		startDate: '2026-11-02',
		endDate: '2026-12-14',
		...overrides
	};
}

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [LARKSPUR];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

const list = () => page.getByRole('list', { name: 'Your Events' });

describe('OrganizerEvents list', () => {
	it('shows each Event with its kind, organizer and dates', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({
			items: [
				event(),
				event({
					code: 'E-SEED-0002',
					name: 'Made-up Old Night',
					kind: 'rec_verified',
					organizer: 'G-GONE-0000',
					startDate: '2026-09-03',
					endDate: '2026-09-03'
				})
			],
			count: 2
		});
		await render(OrganizerEvents, { page: 1 });
		const rows = list().getByRole('listitem');
		const first = rows.first();
		await expect.element(first.getByText('Larkspur Winter League', { exact: true })).toBeVisible();
		await expect.element(first.getByText('League', { exact: true })).toBeVisible();
		await expect
			.element(first.getByText('Larkspur Paddle League · 2 Nov 2026 to 14 Dec 2026'))
			.toBeVisible();
		await expect.element(rows.nth(1).getByText('Verified rec play')).toBeVisible();
		// An organizer the memberships no longer list shows by its code.
		await expect.element(rows.nth(1).getByText('G-GONE-0000 · 3 Sep 2026')).toBeVisible();
		expect(mocked.listOrganizerEvents).toHaveBeenCalledWith(0);
	});

	it("links each Event's results upload, named for the Event", async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		const link = list().getByRole('link', { name: 'Upload results for Larkspur Winter League' });
		await expect
			.element(link)
			.toHaveAttribute('href', '/organizer/events/E-SEED-0001#upload-results');
		await expect.element(link).toHaveTextContent('Upload results');
	});

	it("links each Event's name to its page", async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(list().getByRole('link', { name: 'Larkspur Winter League', exact: true }))
			.toHaveAttribute('href', '/organizer/events/E-SEED-0001');
	});

	it('has no Newer and Older, and no range, when one page is all', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({
			items: Array.from({ length: 20 }, (_, i) => event({ code: `E-SEED-${1000 + i}` })),
			count: 20
		});
		await render(OrganizerEvents, { page: 1 });
		await expect.element(list().getByRole('listitem').first()).toBeVisible();
		await expect.element(page.getByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
		await expect.element(page.getByTestId('range')).not.toBeInTheDocument();
		await expect.element(page.getByText('Newer')).not.toBeInTheDocument();
		await expect.element(page.getByText('Older')).not.toBeInTheDocument();
	});

	it('has the range, Newer and Older on the first of two pages', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 21 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByTestId('range')).toHaveTextContent('1–1 of 21');
		await expect
			.element(page.getByRole('link', { name: 'Older' }))
			.toHaveAttribute('href', '/organizer?page=2');
	});

	it('reads the page it is given, 20 at a time, with Newer and Older', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 41 });
		await render(OrganizerEvents, { page: 2 });
		await expect.element(page.getByTestId('range')).toHaveTextContent('21–21 of 41');
		expect(mocked.listOrganizerEvents).toHaveBeenCalledWith(20);
		await expect
			.element(page.getByRole('link', { name: 'Newer' }))
			.toHaveAttribute('href', '/organizer?page=1');
		await expect
			.element(page.getByRole('link', { name: 'Older' }))
			.toHaveAttribute('href', '/organizer?page=3');
	});

	it('shows an empty state', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByRole('heading', { name: LIST_EMPTY_TITLE })).toBeVisible();
	});

	it('shows a loading state while the list loads', async () => {
		mocked.listOrganizerEvents.mockReturnValue(new Promise(() => {}));
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByRole('status')).toHaveTextContent('Loading your Events…');
	});

	it('shows an error with Try again, which reads the list again', async () => {
		mocked.listOrganizerEvents.mockRejectedValueOnce(
			new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
		);
		mocked.listOrganizerEvents.mockResolvedValueOnce({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByText(LIST_ERROR)).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(list().getByText('Larkspur Winter League', { exact: true })).toBeVisible();
	});
});

describe('OrganizerEvents callouts', () => {
	it('says the trial in one sentence, with the rest behind "What this means"', async () => {
		session.organizers = [
			{
				...LARKSPUR,
				in_trial: true,
				trial: { confirmed_matches: 3, matches_required: 10, earliest_end: '2026-12-28' }
			}
		];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(
				page.getByText('Larkspur Paddle League is in its trial: 3 of 10 matches confirmed.', {
					exact: true
				})
			)
			.toBeVisible();
		// Written out, so a sentence that gets lost or changed fails.
		const rest = [
			'Every new organizer starts with a trial. During it, a match from your Events counts once a player on each team confirms it, or an OPEN moderator releases it.',
			"The trial can end on 28 Dec 2026 at the earliest. The date alone doesn't end it. It also needs all 10 matches confirmed, and no open dispute or possible duplicate hold on your matches."
		];
		for (const text of rest) {
			await expect.element(page.getByText(text, { exact: true })).not.toBeVisible();
		}
		const summary = document.querySelector<HTMLElement>('summary')!;
		expect(summary.textContent.replace(/\s+/g, ' ').trim()).toBe(
			"What this means for Larkspur Paddle League's trial"
		);
		summary.focus();
		await userEvent.keyboard('{Enter}');
		for (const text of rest) {
			await expect.element(page.getByText(text, { exact: true })).toBeVisible();
		}
		const bar = page.getByRole('progressbar', {
			name: 'Larkspur Paddle League: matches confirmed in the trial'
		});
		await expect.element(bar).toHaveAttribute('max', '10');
		await expect.element(bar).toHaveAttribute('value', '3');
		await expect.element(list()).toBeVisible();
	});

	it('shows no trial callout once the trial has ended', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(list()).toBeVisible();
		expect(document.body.textContent).not.toContain('in its trial');
	});

	it('says which organizer waits for verification, and still shows the list', async () => {
		session.organizers = [LARKSPUR, THISTLE];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(page.getByText(waitingForVerification('Thistle Bay Social')))
			.toBeVisible();
		await expect.element(list()).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'New Event' })).toBeVisible();
	});

	it.each(['admin', 'match_manager'] as const)(
		'has no notice for an unverified organizer with no open request, only why there is no New Event (%s)',
		async (role) => {
			session.organizers = [{ ...THISTLE, role, verification_requested: false }];
			mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
			await render(OrganizerEvents, { page: 1 });
			await expect.element(page.getByText(NO_EVENTS_YET, { exact: true })).toBeVisible();
			await expect.element(page.getByRole('button', { name: 'New Event' })).not.toBeInTheDocument();
			await expect.element(page.getByRole('link', { name: /^Apply/ })).not.toBeInTheDocument();
			expect(document.body.textContent).not.toContain("isn't verified yet");
		}
	);

	it('gives an admin See request in the notice of an open request, which already says why', async () => {
		session.organizers = [
			{ ...THISTLE, role: 'admin', verification_requested: false },
			{ ...THISTLE, organizer: 'G-QH5D-9VLM', name: 'Saltmarsh Open Play', role: 'admin' }
		];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(page.getByText(waitingForVerification('Saltmarsh Open Play')))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'See request for Saltmarsh Open Play' }))
			.toHaveAttribute('href', '/organizer/verification/G-QH5D-9VLM');
		expect(document.body.textContent).not.toContain('Thistle Bay Social');
		expect(document.body.textContent).not.toContain("You can't create Events yet.");
	});

	it('has New Event and nothing about an unverified organizer beside a verified one', async () => {
		session.organizers = [LARKSPUR, { ...THISTLE, role: 'admin', verification_requested: false }];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByRole('button', { name: 'New Event' })).toBeVisible();
		expect(document.body.textContent).not.toContain('Thistle Bay Social');
		expect(document.body.textContent).not.toContain("You can't create Events yet.");
	});

	it('leaves each unverified organizer one notice on the page, here or in its row', async () => {
		session.organizers = [
			LARKSPUR,
			THISTLE,
			{ ...THISTLE, organizer: 'G-QH5D-9VLM', name: 'Saltmarsh Open Play' },
			{
				...THISTLE,
				organizer: 'G-TEST-0004',
				name: 'Fenwick Ladder',
				verification_requested: false
			}
		];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await render(YourOrganizers);
		const notices = (name: string) =>
			page.getByText(new RegExp(`^${name} is.* You can create Events once OPEN verifies it\\.$`));
		for (const name of ['Thistle Bay Social', 'Saltmarsh Open Play', 'Fenwick Ladder']) {
			await expect.element(notices(name)).toBeVisible();
			expect(notices(name).elements()).toHaveLength(1);
		}
		expect(notices('Larkspur Paddle League').elements()).toHaveLength(0);
	});

	it('shows a match manager no Apply or See request button', async () => {
		session.organizers = [
			LARKSPUR,
			THISTLE,
			{ ...THISTLE, organizer: 'G-QH5D-9VLM', verification_requested: false }
		];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(page.getByText(waitingForVerification('Thistle Bay Social')))
			.toBeVisible();
		expect(document.body.textContent).not.toContain('Apply');
		expect(document.body.textContent).not.toContain('See request');
	});

	it('shows the two-factor notice with its link inside when two-factor is off', async () => {
		session.mfaEnrolled = false;
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect
			.element(page.getByText('Organizer actions need two-factor authentication.'))
			.toBeVisible();
		const notice = page
			.getByRole('status')
			.filter({ hasText: 'Organizer actions need two-factor authentication.' });
		await expect
			.element(notice.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		expect(page.getByRole('link', { name: 'Set up two-factor' }).elements()).toHaveLength(1);
	});

	it('has no New Event button when no organizer is verified', async () => {
		session.organizers = [THISTLE];
		mocked.listOrganizerEvents.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerEvents, { page: 1 });
		await expect.element(page.getByRole('heading', { name: LIST_EMPTY_TITLE })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'New Event' })).not.toBeInTheDocument();
	});
});

describe('OrganizerEvents delete', () => {
	it('asks first, naming the Event, then reads the page without it', async () => {
		mocked.listOrganizerEvents
			.mockResolvedValueOnce({ items: [event()], count: 1 })
			.mockResolvedValueOnce({ items: [], count: 0 });
		mocked.deleteOrganizerEvent.mockResolvedValue();
		await render(OrganizerEvents, { page: 1 });
		await page.getByRole('button', { name: 'Delete Larkspur Winter League' }).click();
		const confirm = page.getByRole('alertdialog', { name: 'Delete Larkspur Winter League?' });
		await confirm.getByRole('button', { name: 'Delete' }).click();
		await expect.element(page.getByRole('heading', { name: LIST_EMPTY_TITLE })).toBeVisible();
		expect(mocked.deleteOrganizerEvent).toHaveBeenCalledWith('E-SEED-0001');
	});

	it('explains a 409 in the dialog and keeps the row', async () => {
		mocked.listOrganizerEvents.mockResolvedValue({ items: [event()], count: 1 });
		mocked.deleteOrganizerEvent.mockRejectedValue(
			new AppError({ kind: 'conflict', status: 409, code: 'conflict', message: 'x', fields: {} })
		);
		await render(OrganizerEvents, { page: 1 });
		await page.getByRole('button', { name: 'Delete Larkspur Winter League' }).click();
		const confirm = page.getByRole('alertdialog');
		await confirm.getByRole('button', { name: 'Delete' }).click();
		await expect.element(confirm.getByText(DELETE_PROTECTED)).toBeVisible();
		await confirm.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(list().getByRole('listitem')).toBeVisible();
	});
});
