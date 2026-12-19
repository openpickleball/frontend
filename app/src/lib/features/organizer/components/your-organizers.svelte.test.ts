/** "Your organizers" on Organize (frontend#519). Made-up organizers only. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import YourOrganizers from './your-organizers.svelte';

const member = (organizer: string, name: string, rest: Partial<OrganizerMembership> = {}) => ({
	organizer,
	name,
	role: 'admin' as const,
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null,
	...rest
});

beforeEach(() => session.apply({ status: 'signed_in', email: 'admin@example.com' }));
afterEach(() => session.reset());

it('has one row per membership, for both roles, verified or not, with its Platforms link', async () => {
	session.organizers = [
		member('G-TEST-0001', 'Test Paddle League'),
		member('G-TEST-0002', 'Saltmarsh Open Play', { role: 'match_manager', verified: false })
	];
	const screen = await render(YourOrganizers);
	const section = screen.getByRole('region', { name: 'Your organizers' });
	expect(section.getByRole('listitem').elements()).toHaveLength(2);
	await expect
		.element(section.getByRole('link', { name: 'Platforms for Test Paddle League', exact: true }))
		.toHaveAttribute('href', '/organizer/platforms/G-TEST-0001');
	await expect
		.element(section.getByRole('link', { name: 'Platforms for Saltmarsh Open Play', exact: true }))
		.toHaveAttribute('href', '/organizer/platforms/G-TEST-0002');
});

it('shows each OPEN Code, which a club needs to allow the organizer', async () => {
	session.organizers = [
		member('G-TEST-0001', 'Test Paddle League'),
		member('G-TEST-0002', 'Saltmarsh Open Play', { role: 'match_manager', verified: false })
	];
	const screen = await render(YourOrganizers);
	for (const code of ['G-TEST-0001', 'G-TEST-0002']) {
		await expect.element(screen.getByText(`OPEN Code: ${code}`, { exact: true })).toBeVisible();
	}
});

it.each([null, []])('shows nothing with no membership (%s)', async (organizers) => {
	session.organizers = organizers;
	const screen = await render(YourOrganizers);
	expect(screen.getByRole('heading').elements()).toHaveLength(0);
});
