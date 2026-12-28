import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { KIT, sampleMatch } from '../testing.js';
import OrganizerDisputes from './organizer-disputes.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerDisputes: vi.fn(),
	listOrganizerVoidDisputes: vi.fn(async () => ({ items: [], count: 0 })),
	listOrganizerHolds: vi.fn(async () => ({ items: [], count: 0 }))
}));
const list = vi.mocked(services.listOrganizerDisputes);

const MEMBER: OrganizerMembership = {
	organizer: 'O-TEST-0001',
	name: 'Test Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const EVENT = { code: 'E-TEST-0001', name: 'Test Winter League', organizer: MEMBER.organizer };

const disputed = (random: string) =>
	sampleMatch({
		code: buildCode('match', random) as MatchCode,
		status: 'disputed',
		event: EVENT
	});

const section = () => page.getByRole('region', { name: 'Disputes to settle' });
const rows = () => section().getByRole('list', { name: 'Disputes to settle' }).getByRole('link');

beforeEach(() => {
	vi.resetAllMocks();
	matchCache.reset();
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
	// The viewer is a player too, but in none of these matches.
	myCode.code = KIT;
	myCode.status = 'ready';
});
afterEach(() => session.reset());

describe('OrganizerDisputes', () => {
	it('says trial matches are not listed while an organizer is in its trial', async () => {
		session.organizers = [
			{
				...MEMBER,
				in_trial: true,
				trial: { confirmed_matches: 3, matches_required: 10, earliest_end: '2026-12-28' }
			}
		];
		list.mockResolvedValue({ items: [disputed('7QK2H9WD3NF')], count: 1 });
		await render(OrganizerDisputes);
		const first = section().getByText("Matches recorded during your trial aren't listed here.", {
			exact: true
		});
		await expect.element(first).toBeVisible();
		const rest = section().getByText(
			'Only their players can settle a dispute on them, by withdrawing it. Once the trial ends, you can settle disputes on matches recorded after it.',
			{ exact: true }
		);
		await expect.element(rest).not.toBeVisible();
		const summary = section().element().querySelector('summary')!;
		expect(summary.textContent.replace(/\s+/g, ' ').trim()).toBe(
			'What this means for disputes in the trial'
		);
		summary.click();
		await expect.element(rest).toBeVisible();
	});

	it.each(['needs-details', 'confirm-details'] as const)(
		'sends a member who is asked for player details to them, with no form (%s)',
		async (status) => {
			myCode.code = null;
			myCode.status = status;
			if (status === 'confirm-details') {
				myCode.signupDetails = {
					firstName: 'Made-up',
					lastName: 'Manager',
					birthMonth: 5,
					birthYear: 1980,
					genderDivision: 'womens',
					city: '',
					region: '',
					estimatedRating: null
				};
			}
			list.mockResolvedValue({ items: [], count: 0 });
			await render(OrganizerDisputes);
			await expect
				.element(
					section().getByText('You need a player profile to see disputes and held matches here.')
				)
				.toBeVisible();
			await expect
				.element(section().getByRole('link', { name: 'Finish your player profile' }))
				.toHaveAttribute('href', '/profile/details');
			await expect.element(section().getByRole('textbox')).not.toBeInTheDocument();
			await expect.element(section().getByRole('button')).not.toBeInTheDocument();
			expect(list).not.toHaveBeenCalled();

			// The profile is made on that page, or in another view of the same store.
			myCode.code = KIT;
			myCode.status = 'ready';
			await expect.element(section().getByText('No disputes to settle')).toBeVisible();
			expect(list).toHaveBeenCalledWith(0);
		}
	);

	it('has no trial note when no organizer is in its trial', async () => {
		list.mockResolvedValue({ items: [disputed('7QK2H9WD3NF')], count: 1 });
		await render(OrganizerDisputes);
		await expect.element(rows().first()).toBeVisible();
		expect(document.body.textContent).not.toContain("aren't listed here");
	});

	it('lists the disputes the backend gives, each row opening its match', async () => {
		const match = disputed('7QK2H9WD3NF');
		list.mockResolvedValue({ items: [match], count: 1 });
		await render(OrganizerDisputes);
		await expect.element(section()).toBeVisible();
		await expect.element(rows().first()).toHaveAttribute('href', `/matches/${match.code}`);
		expect(list).toHaveBeenCalledWith(0);
	});

	it('pages 20 at a time with Newer and Older, without changing the address', async () => {
		const first = Array.from({ length: 20 }, (_, i) =>
			disputed(`7QK2H9WD3${'23456789ABCDEFGHJKMN'[i]}F`)
		);
		list.mockImplementation(async (offset = 0) =>
			offset === 0 ? { items: first, count: 21 } : { items: [disputed('X4NC2GHJ9VQ')], count: 21 }
		);
		const before = location.href;
		await render(OrganizerDisputes);
		await expect.element(section().getByText('1–20 of 21')).toBeVisible();
		await expect.element(section().getByRole('button', { name: 'Newer' })).toBeDisabled();
		await section().getByRole('button', { name: 'Older' }).click();
		await expect.element(section().getByText('21–21 of 21')).toBeVisible();
		expect(list).toHaveBeenLastCalledWith(20);
		expect(location.href).toBe(before);
		await section().getByRole('button', { name: 'Newer' }).click();
		await expect.element(section().getByText('1–20 of 21')).toBeVisible();
	});

	it('says there are none, and where they will show', async () => {
		list.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerDisputes);
		await expect.element(section().getByText('No disputes to settle')).toBeVisible();
		await expect
			.element(section().getByText("Disputes on your Events' matches show here."))
			.toBeVisible();
	});

	it('says the list did not load, and tries again', async () => {
		list
			.mockRejectedValueOnce(
				new AppError({
					kind: 'server',
					status: 500,
					code: 'server_error',
					message: 'x',
					fields: {}
				})
			)
			.mockResolvedValue({ items: [], count: 0 });
		await render(OrganizerDisputes);
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(section().getByText('No disputes to settle')).toBeVisible();
		expect(list).toHaveBeenCalledTimes(2);
	});

	it('tells a member without two-factor why, with no second link, and asks for no list', async () => {
		session.mfaEnrolled = false;
		await render(OrganizerDisputes);
		await expect
			.element(section().getByText('You need two-factor sign-in to see and settle disputes.'))
			.toBeVisible();
		// The page's top has the link (`OrganizerEvents`), so the section has none of its own.
		await expect
			.element(section().getByRole('link', { name: 'Set up two-factor' }))
			.not.toBeInTheDocument();
		expect(list).not.toHaveBeenCalled();
	});

	it('shows nothing and asks for nothing for an account that is no member', async () => {
		session.organizers = [];
		await render(OrganizerDisputes);
		await expect.element(section()).not.toBeInTheDocument();
		expect(list).not.toHaveBeenCalled();
	});
});

describe('a list that did not load', () => {
	const failure = () =>
		new AppError({ kind: 'server', status: 500, code: 'server_error', message: 'x', fields: {} });
	const found = () => ({ items: [disputed('7QK2H9WD3NF')], count: 1 });
	const none = () => ({ items: [], count: 0 });

	async function pressTryAgain(region: ReturnType<typeof section>) {
		const button = region.getByRole('button', { name: 'Try again' });
		await expect.element(button).toBeVisible();
		(button.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
	}

	beforeEach(() => {
		vi.mocked(services.listOrganizerVoidDisputes).mockResolvedValue(none());
		vi.mocked(services.listOrganizerHolds).mockResolvedValue(none());
	});

	it.each([
		['Disputes to settle', 'listOrganizerDisputes', "Disputes didn't load."],
		['Disputed voids to settle', 'listOrganizerVoidDisputes', "Disputed voids didn't load."],
		['Held matches', 'listOrganizerHolds', "Held matches didn't load."]
	] as const)('names %s, and keeps focus in it after Try again', async (name, service, title) => {
		list.mockResolvedValue(none());
		vi.mocked(services[service])
			.mockRejectedValueOnce(failure())
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(found());
		await render(OrganizerDisputes);
		const region = page.getByRole('region', { name });
		await expect.element(region.getByText(title)).toBeVisible();

		await pressTryAgain(region);
		await expect.element(region).toHaveFocus();
		await expect.element(region.getByText(title)).toBeVisible();

		await pressTryAgain(region);
		await expect.element(region.getByRole('list').getByRole('link')).toBeVisible();
		await expect.element(region).toHaveFocus();
	});

	it('keeps focus in "Disputes to settle" when Try again finds none', async () => {
		list.mockRejectedValueOnce(failure()).mockResolvedValue(none());
		await render(OrganizerDisputes);
		await pressTryAgain(section());
		await expect.element(section().getByText('No disputes to settle')).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	// A section with nothing to show is left out, so focus can't stay in it.
	it('moves focus to the page title when Try again empties a section that then hides', async () => {
		const title = document.body.appendChild(document.createElement('h1'));
		title.tabIndex = -1;
		onTestFinished(() => title.remove());
		list.mockResolvedValue(none());
		vi.mocked(services.listOrganizerHolds)
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(none());
		await render(OrganizerDisputes);
		await pressTryAgain(page.getByRole('region', { name: 'Held matches' }));
		await expect.element(title).toHaveFocus();
	});
});
