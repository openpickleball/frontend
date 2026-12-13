/**
 * `/organizer`: the Events come first, right under the page title, and "Disputes to settle" is its
 * own section after them, so the Events don't read as part of it. For a member without two-factor
 * the top of the page already has the prompt and the "Set up two-factor" link, so the page has one
 * such link.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { session } from '#lib/features/auth/index.js';
import Page from './+page.svelte';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'organizer@example.com' });
	session.organizers = [
		{
			organizer: 'O-TEST-0001',
			name: 'Test Paddle League',
			role: 'admin',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
});
afterEach(() => session.reset());

const render$ = () => render(Page, { props: { data: { page: 1 } } as never }).body;

it('puts the Events under the title and the disputes section after them', () => {
	session.mfaEnrolled = true;
	const body = render$();
	expect(body.indexOf('Loading your Events')).toBeGreaterThan(-1);
	expect(body.indexOf('Loading your Events')).toBeLessThan(body.indexOf('Disputes to settle'));
});

it('has one "Set up two-factor" link for a member without two-factor', () => {
	session.mfaEnrolled = false;
	const body = render$();
	expect(body.match(/Set up two-factor/g)).toHaveLength(1);
	expect(body.indexOf('Organizer actions need two-factor')).toBeLessThan(
		body.indexOf('Disputes to settle')
	);
	expect(body).toContain('You need two-factor sign-in to see and settle disputes.');
});

it('ends with "Your organizers", after the disputes', () => {
	session.mfaEnrolled = true;
	const body = render$();
	expect(body.indexOf('Your organizers')).toBeGreaterThan(body.indexOf('Disputes to settle'));
	expect(body).toContain('/organizer/platforms/O-TEST-0001');
});
