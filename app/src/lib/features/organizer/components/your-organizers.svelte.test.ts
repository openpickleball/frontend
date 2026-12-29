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

it("says in an unverified organizer's row that it isn't verified yet, with Apply for an admin", async () => {
	session.organizers = [member('G-TEST-0002', 'Saltmarsh Open Play', { verified: false })];
	const screen = await render(YourOrganizers);
	const row = screen.getByRole('listitem');
	await expect
		.element(
			row.getByText(
				"Saltmarsh Open Play isn't verified yet. You can create Events once OPEN verifies it.",
				{ exact: true }
			)
		)
		.toBeVisible();
	const apply = row.getByRole('link', {
		name: 'Apply for verification for Saltmarsh Open Play',
		exact: true
	});
	await expect.element(apply).toHaveAttribute('href', '/organizer/verification/G-TEST-0002');
	await expect.element(apply).toHaveTextContent('Apply');
});

it('gives a match manager of an unverified organizer the notice without Apply', async () => {
	session.organizers = [
		member('G-TEST-0002', 'Saltmarsh Open Play', { role: 'match_manager', verified: false })
	];
	const screen = await render(YourOrganizers);
	const row = screen.getByRole('listitem');
	await expect
		.element(row.getByText("Saltmarsh Open Play isn't verified yet.", { exact: false }))
		.toBeVisible();
	await expect.element(row.getByRole('link', { name: /^Apply/ })).not.toBeInTheDocument();
});

it.each([
	['is verified', { verified: true }],
	['has an open request', { verified: false, verification_requested: true }]
])('has no notice and no Apply in the row of an organizer that %s', async (_, rest) => {
	session.organizers = [member('G-TEST-0001', 'Test Paddle League', rest)];
	const screen = await render(YourOrganizers);
	const row = screen.getByRole('listitem');
	await expect.element(row.getByText('OPEN Code: G-TEST-0001', { exact: true })).toBeVisible();
	await expect.element(row.getByRole('link', { name: /^Apply/ })).not.toBeInTheDocument();
	expect(row.element().textContent).not.toContain('verified yet');
});

it('ends the row of an unverified organizer with Close organizer for an admin', async () => {
	session.organizers = [
		member('G-TEST-0002', 'Saltmarsh Open Play', { verified: false, listed: true })
	];
	const screen = await render(YourOrganizers);
	const row = screen.getByRole('listitem');
	const close = row.getByRole('button', {
		name: 'Close organizer, Saltmarsh Open Play',
		exact: true
	});
	await expect.element(close).toHaveTextContent('Close organizer');
	expect([...row.element().querySelectorAll('a, button')].at(-1)).toBe(close.element());
});

it.each([
	['a match manager', { role: 'match_manager' as const, verified: false }],
	['a verified organizer', { verified: true }],
	['an organizer with an open request', { verified: false, verification_requested: true }]
])('has no Close organizer for %s', async (_, rest) => {
	session.organizers = [member('G-TEST-0001', 'Test Paddle League', rest)];
	const screen = await render(YourOrganizers);
	await expect.element(screen.getByRole('listitem')).toBeVisible();
	expect(screen.getByRole('button', { name: /^Close organizer/ }).elements()).toHaveLength(0);
});

it.each([null, []])('shows nothing with no membership (%s)', async (organizers) => {
	session.organizers = organizers;
	const screen = await render(YourOrganizers);
	expect(screen.getByRole('heading').elements()).toHaveLength(0);
});
