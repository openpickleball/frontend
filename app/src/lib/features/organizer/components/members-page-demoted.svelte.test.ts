/**
 * An invite refused because this admin was made a match manager meanwhile (frontend#517). The
 * refusal brings the new role, and the page becomes the match manager's view: the reason must still
 * show, with focus. Made-up organizers, players and addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import MembersPage from './members-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMembers: vi.fn(),
	inviteMember: vi.fn()
}));

const ORG = 'Saltmarsh Open Play';
const ADMIN: OrganizerMembership = {
	organizer: 'G-TEST-0001',
	name: ORG,
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	vi.mocked(services.listMembers).mockResolvedValue([
		{ player: 'P-TEST-0001', display_name: 'Marit Holloway', role: 'admin', you: true }
	]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [ADMIN];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('says why the invite was refused, with focus, in the view it turns into', async () => {
	vi.mocked(services.inviteMember).mockImplementation(async () => {
		// The service reads the memberships again on a 404, before it throws.
		session.organizers = [{ ...ADMIN, role: 'match_manager' }];
		await new Promise((resolve) => setTimeout(resolve, 20));
		throw new AppError({
			kind: 'not_found',
			status: 404,
			code: 'not_found',
			message: 'x',
			fields: {}
		});
	});
	const screen = await render(MembersPage, { code: ADMIN.organizer });
	await screen.getByRole('textbox', { name: 'Email' }).fill('new@example.com');
	await screen.getByRole('button', { name: 'Send invite' }).click();
	await expect.element(screen.getByText(`An admin of ${ORG} manages its members.`)).toBeVisible();
	const alert = screen.getByRole('alert');
	await expect.element(alert).toMatchTextContent(`You can't invite anyone for ${ORG} right now.`);
	await expect.element(alert).toHaveFocus();
});
