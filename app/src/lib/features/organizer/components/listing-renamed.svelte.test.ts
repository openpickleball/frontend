/**
 * Defect: after a change with no clear answer the app reads the membership again, but the open
 * listing dialog kept the old name, so a second press published a name the admin had not agreed to
 * (frontend#512). Made-up organizers only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import YourOrganizers from './your-organizers.svelte';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn()
}));
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession
}));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	setOrganizerListing: vi.fn(),
	freshMembership: vi.fn(async () => MEMBERSHIP)
}));
const setListing = vi.mocked(services.setOrganizerListing);

const EMAIL = 'admin@example.com';
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-TEST-0002',
	name: 'Fenwick Ladder',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	listed: false,
	trial: null
};
const unclear = () =>
	new AppError({ kind: 'network', status: null, code: 'x', message: 'It failed.', fields: {} });

beforeEach(() => {
	refreshSession.mockResolvedValue({ status: 'signed_in', email: EMAIL });
	session.apply({ status: 'signed_in', email: EMAIL });
	session.organizers = [MEMBERSHIP];
	session.mfaEnrolled = true;
});
afterEach(() => {
	vi.clearAllMocks();
	session.reset();
});

async function sendWith(after: OrganizerMembership[]) {
	// The service read the memberships after the unclear answer, and the app has them.
	setListing.mockImplementationOnce(async () => {
		session.organizers = after;
		throw unclear();
	});
	const screen = await render(YourOrganizers);
	await screen.getByRole('button', { name: 'List on openpb.org, Fenwick Ladder' }).click();
	const dialog = screen.getByRole('dialog');
	await dialog.getByRole('button', { name: 'List organizer' }).click();
	await expect.element(dialog.getByRole('alert')).toHaveFocus();
	await expect
		.element(dialog.getByRole('alert'))
		.toMatchTextContent("We can't tell if that worked. Check your connection and try again.");
	return dialog;
}

it('asks about the name as it is now before another press', async () => {
	const dialog = await sendWith([{ ...MEMBERSHIP, name: 'Marit Holloway' }]);
	await expect.element(dialog).toHaveAccessibleName('List Marit Holloway on openpb.org?');
	await expect
		.element(dialog)
		.toHaveAccessibleDescription(expect.stringContaining('see the name Marit Holloway'));
	setListing.mockResolvedValueOnce(undefined);
	await dialog.getByRole('button', { name: 'List organizer' }).click();
	await expect.element(dialog).not.toBeInTheDocument();
	expect(setListing.mock.calls).toEqual([
		['G-TEST-0002', true],
		['G-TEST-0002', true]
	]);
});

it('keeps its text when the membership is gone', async () => {
	const dialog = await sendWith([{ ...MEMBERSHIP, organizer: 'G-TEST-0003', name: 'Saltmarsh' }]);
	await expect.element(dialog).toHaveAccessibleName('List Fenwick Ladder on openpb.org?');
});
