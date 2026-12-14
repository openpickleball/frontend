import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import DataPage from './data/+page.svelte';
import DetailsPage from './details/+page.svelte';
import PasskeysPage from './passkeys/+page.svelte';
import PrivacyPage from './privacy/+page.svelte';
import SecurityPage from './security/+page.svelte';

/** The visible text of some rendered HTML: the text between its tags, joined by spaces. */
const textOf = (html: string) =>
	[...`>${html}<`.matchAll(/>([^<]*)</g)]
		.map((m) => m[1].trim())
		.filter(Boolean)
		.join(' ')
		.replace(/\s+/g, ' ');

afterEach(() => {
	session.reset();
	myCode.reset();
});

describe('the pages under Profile', () => {
	it.each<[string, Component, string, string]>([
		['Profile details', DetailsPage, '/settings', 'Settings'],
		['Profile visibility', PrivacyPage, '/settings', 'Settings'],
		['Copy of your data', DataPage, '/settings', 'Settings'],
		['Password and security', SecurityPage, '/settings', 'Settings'],
		['Passkeys', PasskeysPage, '/settings', 'Settings']
	])('%s has a back link to %s above its title', (title, page, href, label) => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		const body = render(page).body;
		const link = body.match(new RegExp(`<a[^>]*href="${href}"[^>]*>(.*?)</a>`, 's'));
		expect(link).not.toBeNull();
		expect(textOf(link![1])).toBe(label);
		expect(body.indexOf(link![0])).toBeLessThan(body.indexOf('<h1'));
		expect(textOf(body.match(/<h1[^>]*>(.*?)<\/h1>/s)![1])).toBe(title);
	});

	it('Copy of your data offers the emailed download link, not an email to us', () => {
		const body = render(DataPage).body;
		expect(body).not.toContain('mailto:info@openpb.org');
		expect(textOf(body)).not.toContain('not ready yet');
		expect(textOf(body)).toContain('You can always get a copy of your data.');
		expect(textOf(body)).toContain('Email me a download link');
	});
});

describe('the Password and security page', () => {
	function renderSecurity() {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		return render(SecurityPage).body;
	}

	const rowOf = (body: string, href: string) => {
		const link = body.match(new RegExp(`<a href="${href}"[^>]*>(.*?)</a>`, 's'));
		return link ? textOf(link[1]) : null;
	};

	it('has the change password form, then the two-factor and signed-in devices rows', () => {
		const body = renderSecurity();
		expect(textOf(body.match(/<legend[^>]*>(.*?)<\/legend>/s)![1])).toBe('Change password');
		const titles = [...body.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => textOf(m[1]));
		expect(titles).toEqual(['Two-factor and devices']);
		expect(body.indexOf('<legend')).toBeLessThan(body.indexOf('<h2'));
		expect(rowOf(body, '/profile/two-factor')).toBe('Two-factor authentication');
		expect(rowOf(body, '/account/sessions')).toBe('Signed-in devices');
		expect(body.indexOf('href="/profile/two-factor"')).toBeLessThan(
			body.indexOf('href="/account/sessions"')
		);
	});

	it('says whether two-factor is on, and nothing while it is unknown', () => {
		expect(rowOf(renderSecurity(), '/profile/two-factor')).toBe('Two-factor authentication');
		session.mfaEnrolled = true;
		expect(rowOf(render(SecurityPage).body, '/profile/two-factor')).toBe(
			'Two-factor authentication On'
		);
		session.mfaEnrolled = false;
		expect(rowOf(render(SecurityPage).body, '/profile/two-factor')).toBe(
			'Two-factor authentication Off'
		);
	});

	it('names the two-factor methods that are on (frontend#440)', () => {
		renderSecurity();
		session.mfaEnrolled = true;
		session.totp = true;
		session.passkeys = 2;
		expect(rowOf(render(SecurityPage).body, '/profile/two-factor')).toBe(
			'Two-factor authentication On: authenticator app and passkeys'
		);
	});

	it('has a Passkeys row between two-factor and signed-in devices (frontend#574)', () => {
		const body = renderSecurity();
		const at = (href: string) => body.indexOf(`href="${href}"`);
		expect(at('/profile/two-factor')).toBeLessThan(at('/profile/passkeys'));
		expect(at('/profile/passkeys')).toBeLessThan(at('/account/sessions'));
	});

	it('says how many passkeys there are, and nothing while unknown (frontend#574)', () => {
		expect(rowOf(renderSecurity(), '/profile/passkeys')).toBe('Passkeys');
		for (const [passkeys, text] of [
			[0, 'Passkeys None'],
			[1, 'Passkeys 1 passkey'],
			[2, 'Passkeys 2 passkeys']
		] as const) {
			session.passkeys = passkeys;
			expect(rowOf(render(SecurityPage).body, '/profile/passkeys')).toBe(text);
		}
	});

	it('shows nothing but the title to a signed-out visitor', () => {
		const body = render(SecurityPage).body;
		expect(body).not.toContain('<form');
		expect(body).not.toContain('<h2');
	});
});

describe('the Passkeys page (frontend#574)', () => {
	it('has its own tab title and shows nothing but the title to a signed-out visitor', () => {
		const { body, head } = render(PasskeysPage);
		expect(head).toContain('<title>Passkeys · OPEN Pickleball</title>');
		expect(body).toContain('<h1');
		expect(body).not.toContain('role="status"');
	});

	it('loads the passkeys, not the two-factor settings, for a signed-in player', () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		const text = textOf(render(PasskeysPage).body);
		expect(text).toContain('Loading your passkeys…');
		expect(text).not.toContain('two-factor');
	});
});
