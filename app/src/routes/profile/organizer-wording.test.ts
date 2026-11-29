import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { session } from '#lib/features/auth/index.js';
import ProfilePage from './+page.svelte';
import SecurityPage from './security/+page.svelte';
import TwoFactorPage from './two-factor/+page.svelte';

const MEMBERSHIP = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
} as const;

const pages: [string, Component][] = [
	['the profile page', ProfilePage],
	['the Password and security page', SecurityPage],
	['the two-factor page', TwoFactorPage]
];

afterEach(() => session.reset());

describe('organizer wording on the profile, security and two-factor pages', () => {
	it.each(pages)('says nothing about organizers on %s to a non-member', (_, page) => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		session.organizers = [];
		session.mfaEnrolled = false;
		const { body } = render(page);
		expect(body).not.toMatch(/organizer/i);
	});

	it.each(pages)('prompts an organizer member without two-factor on %s', (_, page) => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		session.mfaEnrolled = false;
		const { body } = render(page);
		expect(body).toContain('Organizer actions need two-factor authentication.');
	});
});
