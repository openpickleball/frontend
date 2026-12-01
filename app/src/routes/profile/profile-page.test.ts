import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { APP_COMMIT, APP_VERSION, versionLabel } from '#lib/ui/app-version.js';
import { PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';
import ProfilePage from './+page.svelte';
import DataPage from './data/+page.svelte';
import DetailsPage from './details/+page.svelte';
import PrivacyPage from './privacy/+page.svelte';
import SecurityPage from './security/+page.svelte';

/** A made-up organizer membership, as `organizer-wording.test.ts` uses. */
const MEMBERSHIP: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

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
	it('has the settings groups in order, then Sign out', () => {
		const body = renderSignedIn();
		const titles = [...body.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => textOf(m[1]));
		expect(titles).toEqual(['Account', 'Privacy', 'Your data', 'Help and about']);
		expect(body.lastIndexOf('Sign out')).toBeGreaterThan(body.indexOf('App version'));
	});

	it('links each settings row to its page', () => {
		const body = renderSignedIn();
		for (const [href, title] of [
			['/profile/details', 'Profile details'],
			['/profile/security', 'Password and security'],
			['/profile/privacy', 'Profile visibility'],
			['/profile/data', 'Copy of your data']
		]) {
			const link = body.match(new RegExp(`<a href="${href}"[^>]*>(.*?)</a>`, 's'));
			expect(link, href).not.toBeNull();
			expect(textOf(link![1])).toContain(title);
			expect(link![0]).not.toContain('target=');
		}
	});

	it('starts Account with Profile details, then Password and security, and no Name row', () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*Account.*?<\/section>/s);
		expect(section).not.toBeNull();
		const rows = [...section![0].matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((m) => textOf(m[1]));
		expect(rows).toEqual([
			'Profile details Name, email, city and region',
			'Password and security Password, two-factor and signed-in devices'
		]);
		expect(body).not.toContain('data-testid="profile-name"');
		expect(textOf(body)).not.toContain('Tamsin V.');
	});

	it('opens the terms and the privacy policy in a new tab, as the footer does', () => {
		const body = renderSignedIn();
		for (const [href, title] of [
			[TERMS_URL, 'Terms of Service'],
			[PRIVACY_URL, 'Privacy Policy']
		]) {
			const link = body.match(new RegExp(`<a href="${href}"[^>]*>(.*?)</a>`, 's'));
			expect(link, href).not.toBeNull();
			expect(link![0]).toContain('target="_blank"');
			expect(link![0]).toContain('rel="noopener"');
			expect(textOf(link![1])).toBe(`${title} (opens in a new tab)`);
		}
	});

	it('has a Send feedback row that opens a dialog', () => {
		const body = renderSignedIn();
		const button = body.match(/<button[^>]*>(?:(?!<\/button>).)*Send feedback.*?<\/button>/s);
		expect(button).not.toBeNull();
		expect(button![0]).toContain('aria-haspopup="dialog"');
	});

	it('shows the feedback icon on the Send feedback row, not a chevron', () => {
		const body = renderSignedIn();
		const button = body.match(/<button[^>]*>(?:(?!<\/button>).)*Send feedback.*?<\/button>/s);
		expect(button![0]).toContain('lucide-message-square-text');
		expect(button![0]).not.toContain('lucide-chevron-right');
	});

	it('has a Delete your account row after Copy of your data that opens a dialog', () => {
		const body = renderSignedIn();
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*Your data.*?<\/section>/s);
		expect(section).not.toBeNull();
		const rows = [...section![0].matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((m) => m[1]);
		expect(rows.map((row) => textOf(row))).toEqual([
			'Copy of your data How to get a copy of what OPEN holds',
			'Delete your account What goes, what stays, and how to confirm'
		]);
		const button = rows[1].match(/<button[^>]*>.*<\/button>/s);
		expect(button).not.toBeNull();
		expect(button![0]).toContain('aria-haspopup="dialog"');
	});

	/** The rows of Help and about, as text. */
	const helpAndAbout = (body: string) => {
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*Help and about.*?<\/section>/s);
		expect(section).not.toBeNull();
		return [...section![0].matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((m) => textOf(m[1]));
	};

	/** The help link with this subject, or null. */
	const helpLink = (body: string, subject: string) =>
		body.match(
			new RegExp(`<a href="mailto:info@openpb\\.org\\?subject=${subject}"[^>]*>(.*?)</a>`, 's')
		);

	it('lists the player and partner help rows to a non-member, after Send feedback', () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		session.organizers = [];
		const body = render(ProfilePage).body;
		expect(helpAndAbout(body)).toEqual([
			"Send feedback Tell us what works and what doesn't",
			'Help for players Email info@openpb.org',
			'Help for partners Email info@openpb.org',
			'Terms of Service (opens in a new tab)',
			'Privacy Policy (opens in a new tab)',
			`App version ${versionLabel(APP_VERSION, APP_COMMIT)}`
		]);
		expect(body).not.toContain('Organizer%20help');
	});

	it('shows no organizer help while the memberships are loading', () => {
		const body = renderSignedIn();
		expect(body).not.toContain('Organizer%20help');
		expect(helpLink(body, 'Player%20help')).not.toBeNull();
	});

	it('lists the organizer help row between players and partners to a member', () => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		expect(helpAndAbout(render(ProfilePage).body).slice(0, 5)).toEqual([
			"Send feedback Tell us what works and what doesn't",
			'Help for players Email info@openpb.org',
			'Help for organizers Email info@openpb.org',
			'Help for partners Email info@openpb.org',
			'Terms of Service (opens in a new tab)'
		]);
	});

	it('links each help row to an email with its own subject, in the same tab', () => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		const body = render(ProfilePage).body;
		for (const [subject, title] of [
			['Player%20help', 'Help for players'],
			['Organizer%20help', 'Help for organizers'],
			['Partner%20help', 'Help for partners']
		]) {
			const link = helpLink(body, subject);
			expect(link, subject).not.toBeNull();
			expect(textOf(link![1])).toBe(`${title} Email info@openpb.org`);
			expect(link![0]).not.toContain('target=');
			const icon = link![1].match(/<svg[^>]*>/);
			expect(icon, title).not.toBeNull();
			expect(icon![0]).toContain('lucide-mail');
			expect(icon![0]).toContain('aria-hidden="true"');
		}
	});

	it('has no Become an organizer row, because there is no application yet', () => {
		expect(textOf(renderSignedIn())).not.toMatch(/become an organizer/i);
	});

	it('shows the app version and commit from the build', () => {
		const body = renderSignedIn();
		const version = body.match(/data-testid="app-version"[^>]*>(.*?)<\/span>/s);
		expect(textOf(version![1])).toBe(versionLabel(APP_VERSION, APP_COMMIT));
	});

	it('has the two-factor row on Password and security, not here', () => {
		const body = renderSignedIn();
		expect(body).not.toContain('href="/profile/two-factor"');
		expect(textOf(body)).not.toContain('Two-factor authentication');
	});

	it('shows no rows for settings that do not exist yet, and no numbers', () => {
		const text = textOf(renderSignedIn());
		expect(text).not.toMatch(/coming soon|leaderboard|connected apps/i);
		expect(text).not.toMatch(/rating|stats|matches/i);
	});

	it('shows no settings to a signed-out visitor', () => {
		const body = render(ProfilePage).body;
		expect(body).not.toContain('<h2');
		expect(body).not.toContain('Sign out');
	});
});

describe('the settings pages under Profile', () => {
	it.each<[string, Component]>([
		['Profile details', DetailsPage],
		['Profile visibility', PrivacyPage],
		['Copy of your data', DataPage],
		['Password and security', SecurityPage]
	])('%s has a back link to Profile above its title', (title, page) => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		const body = render(page).body;
		const back = body.search(/<a[^>]*href="\/profile"/);
		expect(back).toBeGreaterThan(-1);
		expect(back).toBeLessThan(body.indexOf('<h1'));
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

	it('shows nothing but the title to a signed-out visitor', () => {
		const body = render(SecurityPage).body;
		expect(body).not.toContain('<form');
		expect(body).not.toContain('<h2');
	});
});
