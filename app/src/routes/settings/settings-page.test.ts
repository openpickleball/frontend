import { afterEach, describe, expect, it } from 'vitest';
import { PUBLIC_STATUS_URL } from '$app/env/public';
import { render } from 'svelte/server';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { devicePush } from '#lib/features/notifications/index.js';
import { myCode } from '#lib/features/players/index.js';
import { APP_COMMIT, APP_VERSION, versionLabel } from '#lib/ui/app-version.js';
import { PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';
import SettingsPage from './+page.svelte';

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
	return render(SettingsPage).body;
}

afterEach(() => {
	session.reset();
	myCode.reset();
	devicePush.status = 'checking';
});

/** myCode as the gate leaves it once the backend sent the player's code and name. */
function readyCode(displayName: string) {
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.displayName = displayName;
	myCode.status = 'ready';
}

describe('the settings page', () => {
	it('has the settings groups in order, then Sign out', () => {
		const body = renderSignedIn();
		const titles = [...body.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => textOf(m[1]));
		// Display first, with the Simple view switch, for every player (frontend#764).
		expect(titles).toEqual([
			'Display',
			'Account',
			'Emails',
			'Privacy',
			'Your data',
			'Help and about'
		]);
		expect(body.lastIndexOf('Sign out')).toBeGreaterThan(body.indexOf('App version'));
	});

	it('adds Notifications after Account once this device can get web push', () => {
		devicePush.status = 'off';
		const body = renderSignedIn();
		const titles = [...body.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => textOf(m[1]));
		expect(titles).toEqual([
			'Display',
			'Account',
			'Notifications',
			'Emails',
			'Privacy',
			'Your data',
			'Help and about'
		]);
		expect(textOf(body)).toContain('Allow notifications on this device');
	});

	it('leaves Notifications out where the device has no web push or push is off', () => {
		for (const status of ['hidden', 'unavailable'] as const) {
			devicePush.status = status;
			expect(renderSignedIn()).not.toContain('Allow notifications on this device');
		}
	});

	it('links each settings row to its page', () => {
		const body = renderSignedIn();
		for (const [href, title] of [
			['/profile/security', 'Password and security'],
			['/profile/privacy', 'Profile visibility'],
			['/profile/connected-apps', 'Connected apps'],
			['/profile/data', 'Copy of your data']
		]) {
			const link = body.match(new RegExp(`<a href="${href}"[^>]*>(.*?)</a>`, 's'));
			expect(link, href).not.toBeNull();
			expect(textOf(link![1])).toContain(title);
			expect(link![0]).not.toContain('target=');
		}
	});

	it('has Connected apps after Profile visibility in Privacy', () => {
		const body = renderSignedIn();
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*Privacy.*?<\/section>/s);
		expect(section).not.toBeNull();
		expect([...section![0].matchAll(/<a href="([^"]*)"/g)].map((m) => m[1])).toEqual([
			'/profile/privacy',
			'/profile/connected-apps'
		]);
		expect(textOf(section![0])).toContain('Apps linked to your OPEN account');
	});

	it('has no Connected apps row for a signed-out visitor', () => {
		const body = render(SettingsPage).body;
		expect(body).not.toContain('/profile/connected-apps');
		expect(textOf(body)).not.toContain('Connected apps');
	});

	it('has Profile details, then Password and security in Account, and no Name row', () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		const section = body.match(/<section[^>]*>(?:(?!<\/section>).)*Account.*?<\/section>/s);
		expect(section).not.toBeNull();
		const rows = [...section![0].matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map((m) => textOf(m[1]));
		expect(rows).toEqual([
			'Profile details Name, email, city and region',
			'Password and security Password, two-factor and signed-in devices'
		]);
		expect(section![0]).toContain('href="/profile/details"');
		expect(textOf(body)).not.toContain('Tamsin V.');
	});

	it('has no OPEN Code strip: the code is on Home', () => {
		readyCode('Tamsin V.');
		const body = renderSignedIn();
		expect(body).not.toContain('data-testid="my-code"');
		expect(textOf(body)).not.toContain('Copy code');
	});

	it('has the title Settings', () => {
		expect(textOf(renderSignedIn().match(/<h1[^>]*>(.*?)<\/h1>/s)![1])).toBe('Settings');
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

	it('links Status to the status page in a new tab, after Privacy Policy', () => {
		const body = renderSignedIn();
		// The address from src/test-env.ts, the default a build players get without the setting.
		// env.test.ts proves how the setting is read.
		// Svelte escapes `&` in attributes, so match the escaped form.
		const href = PUBLIC_STATUS_URL.replaceAll('&', '&amp;').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const link = body.match(new RegExp(`<a href="${href}"[^>]*>(.*?)</a>`, 's'));
		expect(link).not.toBeNull();
		expect(link![0]).toContain('target="_blank"');
		expect(link![0]).toContain('rel="noopener"');
		expect(textOf(link![1])).toBe('Status (opens in a new tab)');
		const at = body.indexOf(link![0]);
		expect(at).toBeGreaterThan(body.indexOf(`href="${PRIVACY_URL}"`));
		expect(at).toBeLessThan(body.indexOf('App version'));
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
		const body = render(SettingsPage).body;
		expect(helpAndAbout(body)).toEqual([
			"Send feedback Tell us what works and what doesn't",
			'Become an organizer Run events and send their results to OPEN',
			'Create a club Choose which organizers can use its name',
			'Help for players Email info@openpb.org',
			'Help for partners Email info@openpb.org',
			'Terms of Service (opens in a new tab)',
			'Privacy Policy (opens in a new tab)',
			'Status (opens in a new tab)',
			'Language English',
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
		expect(helpAndAbout(render(SettingsPage).body).slice(0, 7)).toEqual([
			"Send feedback Tell us what works and what doesn't",
			'Become an organizer Run events and send their results to OPEN',
			'Create a club Choose which organizers can use its name',
			'Help for players Email info@openpb.org',
			'Help for organizers Email info@openpb.org',
			'Help for partners Email info@openpb.org',
			'Terms of Service (opens in a new tab)'
		]);
	});

	it('links each help row to an email with its own subject, in the same tab', () => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		const body = render(SettingsPage).body;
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

	it('has a Create a club row for every player, linking to /clubs/new', () => {
		for (const organizers of [null, [], [{ ...MEMBERSHIP }]]) {
			session.apply({ status: 'signed_in', email: 'organizer@example.com' });
			session.organizers = organizers;
			const link = render(SettingsPage).body.match(/<a href="\/clubs\/new"[^>]*>(.*?)<\/a>/s);
			expect(link).not.toBeNull();
			expect(textOf(link![1])).toBe('Create a club Choose which organizers can use its name');
		}
	});

	it('has a Become an organizer row for a member too, linking to /organizer/new', () => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		session.organizers = [{ ...MEMBERSHIP }];
		const link = render(SettingsPage).body.match(/<a href="\/organizer\/new"[^>]*>(.*?)<\/a>/s);
		expect(link).not.toBeNull();
		expect(textOf(link![1])).toBe('Become an organizer Run events and send their results to OPEN');
		expect(link![0]).not.toContain('target=');
	});

	it('shows English as the language, in a row that opens nothing', () => {
		const body = renderSignedIn();
		const value = body.match(/data-testid="app-language"[^>]*>(.*?)<\/span>/s);
		expect(value).not.toBeNull();
		expect(textOf(value![1])).toBe('English');
		const row = helpAndAbout(body).indexOf('Language English');
		expect(row).toBeGreaterThan(-1);
		const item = [...body.matchAll(/<li[^>]*>(.*?)<\/li>/gs)].find((m) =>
			m[1].includes('app-language')
		);
		expect(item![1]).not.toMatch(/<a[\s>]|<button[\s>]/);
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
		// The Emails section is still loading in this render. Loaded, it names matches and ratings.
		const text = textOf(renderSignedIn());
		expect(text).not.toMatch(/coming soon|leaderboard/i);
		expect(text).not.toMatch(/rating|stats|matches/i);
	});

	it('shows no settings to a signed-out visitor', () => {
		const body = render(SettingsPage).body;
		expect(body).not.toContain('<h2');
		expect(body).not.toContain('Sign out');
	});
});
