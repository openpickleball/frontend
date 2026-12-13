/**
 * "Already listed" by the client ID goes once that platform is removed (frontend#519): it is not
 * listed any more. Made-up organizers and platforms only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import PlatformsPage from './platforms-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listOrganizerPlatforms: vi.fn(),
	grantPlatform: vi.fn(),
	removePlatformGrant: vi.fn()
}));

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [
		{
			organizer: 'G-QH5D-9VLM',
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

it('does not say that a removed platform is already listed, and keeps the typed ID', async () => {
	vi.mocked(services.listOrganizerPlatforms).mockResolvedValue([
		{
			application: 'd-wren',
			name: 'Bracketwren',
			relation: 'grant',
			status: 'active',
			granted_at: '2026-05-11T12:00:00Z'
		}
	]);
	vi.mocked(services.grantPlatform).mockRejectedValue(
		new AppError({
			kind: 'conflict',
			status: 409,
			code: 'already_granted',
			message: 'x',
			fields: {}
		})
	);
	vi.mocked(services.removePlatformGrant).mockResolvedValue();
	const screen = await render(PlatformsPage, { code: 'G-QH5D-9VLM' });
	const field = screen.getByRole('textbox', { name: 'Client ID' });
	await field.fill('d-wren');
	await screen.getByRole('button', { name: 'Grant access' }).click();
	await expect
		.element(field)
		.toHaveAccessibleDescription('This platform is already listed for Saltmarsh Open Play.');

	await screen.getByRole('button', { name: 'Remove access for Bracketwren' }).click();
	await screen.getByRole('alertdialog').getByRole('button', { name: 'Remove access' }).click();
	await expect
		.element(screen.getByText('Bracketwren no longer has access for Saltmarsh Open Play.'))
		.toBeVisible();
	await expect.element(field).toHaveAccessibleDescription('The platform gives you its client ID.');
	await expect.element(field).toHaveValue('d-wren');
});
