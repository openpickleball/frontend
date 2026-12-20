import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { session } from '#lib/features/auth/index.js';
import SettingsPage from '../settings/+page.svelte';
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
	['the settings page', SettingsPage],
	['the Password and security page', SecurityPage],
	['the two-factor page', TwoFactorPage]
];

afterEach(() => session.reset());

describe('organizer wording on the settings, security and two-factor pages', () => {
	it.each(pages)(
		'says nothing about organizers on %s to a non-member, but the two rows for every player',
		(_, page) => {
			session.apply({ status: 'signed_in', email: 'player@example.com' });
			session.organizers = [];
			session.mfaEnrolled = false;
			const { body } = render(page);
			// Settings has the two ways in for every player (#424, #518). Its Emails section is still
			// loading in this render. Loaded, it says who records a match (#784):
			// e2e/help-links.spec.ts and e2e/two-factor.spec.ts cover the loaded page.
			const rest = body.replace(/<a href="\/(?:organizer|clubs)\/new"[^>]*>.*?<\/a>/gs, '');
			expect(rest).not.toMatch(/organizer/i);
		}
	);

	it.each(pages)('prompts an organizer member without two-factor on %s', (_, page) => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		session.mfaEnrolled = false;
		const { body } = render(page);
		expect(body).toContain('Organizer actions need two-factor authentication.');
	});
});
