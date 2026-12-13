import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { matchCache } from '../cache.svelte.js';
import * as services from '../services.js';
import { DISPUTES_TRIAL_NOTE } from '../settle.js';
import { KIT, sampleMatch } from '../testing.js';
import OrganizerDisputes from './organizer-disputes.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerDisputes: vi.fn(),
	listOrganizerVoidDisputes: vi.fn(async () => ({ items: [], count: 0 }))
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
		await expect.element(section().getByText(DISPUTES_TRIAL_NOTE)).toBeVisible();
	});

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
