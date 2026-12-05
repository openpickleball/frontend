import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import ProfilePage from './+page.svelte';
import DataPage from './data/+page.svelte';
import DetailsPage from './details/+page.svelte';
import PrivacyPage from './privacy/+page.svelte';
import SecurityPage from './security/+page.svelte';

/** The visible text of some rendered HTML: the text between its tags, joined by spaces. */
const textOf = (html: string) =>
	[...`>${html}<`.matchAll(/>([^<]*)</g)]
		.map((m) => m[1].trim())
		.filter(Boolean)
		.join(' ')
		.replace(/\s+/g, ' ');

function renderSignedIn() {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	return render(ProfilePage).body;
}

afterEach(() => {
	session.reset();
	myCode.reset();
});

/** myCode as the gate leaves it once the backend sent the player's code and name. */
function readyCode(displayName: string) {
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.displayName = displayName;
	myCode.status = 'ready';
}

describe('the profile page', () => {
	it('has the title Profile, the OPEN code with Copy code, then About you', () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		expect(textOf(body.match(/<h1[^>]*>(.*?)<\/h1>/s)![1])).toBe('Profile');
		const titles = [...body.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => textOf(m[1]));
		expect(titles).toEqual(['About you']);
	});

	it("lists Profile details, then View your profile, which opens the player's own page", () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*About you.*?<\/section>/s);
		expect(section).not.toBeNull();
		const rows = [...section![0].matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((m) => textOf(m[1]));
		expect(rows).toEqual([
			'Profile details Name, email, city and region',
			'View your profile Your profile page, as you see it'
		]);
		expect(body).toContain('href="/profile/details"');
		expect(body).toContain(`href="/players/${myCode.code}"`);
	});

	it('leaves out View your profile until the code is known', () => {
		const body = renderSignedIn();
		expect(body).toContain('href="/profile/details"');
		expect(textOf(body)).not.toContain('View your profile');
	});

	it('has none of the settings groups, Sign out or the app version', () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		for (const text of [
			'Account',
			'Privacy',
			'Your data',
			'Help and about',
			'Sign out',
			'App version',
			'Profile visibility',
			'Password and security'
		]) {
			expect(textOf(body), text).not.toContain(text);
		}
	});

	it('shows nothing but the title to a signed-out visitor', () => {
		const body = render(ProfilePage).body;
		expect(body).not.toContain('<h2');
		expect(body).not.toContain('Sign out');
	});
});

describe('the pages under Profile', () => {
	it.each<[string, Component, string, string]>([
		['Profile details', DetailsPage, '/profile', 'Profile'],
		['Profile visibility', PrivacyPage, '/settings', 'Settings'],
		['Copy of your data', DataPage, '/settings', 'Settings'],
		['Password and security', SecurityPage, '/settings', 'Settings']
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

	it('shows nothing but the title to a signed-out visitor', () => {
		const body = render(SecurityPage).body;
		expect(body).not.toContain('<form');
		expect(body).not.toContain('<h2');
	});
});
