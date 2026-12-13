/**
 * The names of a member's buttons with the app's styles on (frontend#517). A part that is hidden
 * from sight is a box of its own there, so a browser puts a space before it, and a name in two
 * parts read "Make admin , Corin Ashby". Made-up organizers and players only.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import MembersPage from './members-page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listMembers: vi.fn()
}));

const CODE = 'G-TEST-0001';

beforeEach(() => {
	vi.mocked(services.listMembers).mockResolvedValue([
		{ player: 'P-TEST-0001', display_name: 'Marit Holloway', role: 'admin', you: true },
		{ player: 'P-TEST-0002', display_name: 'Corin Ashby', role: 'match_manager', you: false }
	]);
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [
		{
			organizer: CODE,
			name: 'Saltmarsh Open Play',
			role: 'admin',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it.each([
	'Make match manager, Marit Holloway',
	'Leave, Marit Holloway',
	'Make admin, Corin Ashby',
	'Remove, Corin Ashby'
])('names the button "%s"', async (name) => {
	const screen = await render(MembersPage, { code: CODE });
	await expect.element(screen.getByRole('button', { name, exact: true })).toBeVisible();
});
