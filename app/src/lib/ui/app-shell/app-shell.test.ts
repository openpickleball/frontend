import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import AppShell from './app-shell.svelte';
import { NAV_ITEMS, PROFILE_ITEM, isCurrent, navItems, needsYouName, tabItems } from './nav.js';

const children = createRawSnippet(() => ({ render: () => '<h1>Stub</h1>' }));

function shell(pathname: string, organizer?: boolean) {
	return render(AppShell, { props: { pathname, children, organizer } }).body;
}

/** The phone's top bar: the header hidden from 1024px. */
function topBar(body: string): string {
	return body.match(/<header[^>]*lg:hidden[\s\S]*?<\/header>/)?.[0] ?? '';
}

/** The top bar's Profile link, or undefined. */
function profileLink(body: string): string | undefined {
	return topBar(body).match(/<a[^>]*aria-label="Profile"[^>]*>/)?.[0];
}

/** The markup of the nav landmark that starts at the nth `<nav`. */
function navs(body: string): string[] {
	return body.match(/<nav[\s\S]*?<\/nav>/g) ?? [];
}

describe('isCurrent', () => {
	const [home, record, matches, ratings, players, profile] = NAV_ITEMS;

	it('matches Home only on /', () => {
		expect(isCurrent(home, '/')).toBe(true);
		expect(isCurrent(home, '/record')).toBe(false);
	});

	it('matches a page and the pages under it', () => {
		expect(isCurrent(matches, '/matches')).toBe(true);
		expect(isCurrent(matches, '/matches/M-7QK2-H9WD-3NFA')).toBe(true);
		expect(isCurrent(record, '/matches')).toBe(false);
		expect(isCurrent(profile, '/profiles')).toBe(false);
		expect(isCurrent(ratings, '/ratings')).toBe(true);
		expect(isCurrent(profile, '/ratings')).toBe(false);
	});

	it('matches Players on the Players page and on a player profile', () => {
		expect(isCurrent(players, '/players')).toBe(true);
		expect(isCurrent(players, '/players/P-9HJD-3XKB')).toBe(true);
		expect(isCurrent(players, '/playersx')).toBe(false);
		expect(isCurrent(profile, '/players')).toBe(false);
	});

	it('matches nothing on account pages', () => {
		for (const item of NAV_ITEMS) expect(isCurrent(item, '/account/login')).toBe(false);
	});

	it('marks Profile on the signed-in devices page, a settings page under it', () => {
		expect(isCurrent(profile, '/account/sessions')).toBe(true);
		for (const item of [home, record, matches, ratings, players]) {
			expect(isCurrent(item, '/account/sessions')).toBe(false);
		}
		expect(isCurrent(profile, '/account/sessionsx')).toBe(false);
	});
});

describe('AppShell', () => {
	it('lists Home, Record, Matches, Ratings and Players in the tab bar, and Profile in the side nav', () => {
		const [side, tabs] = [shell('/')].flatMap(navs);
		const hrefsOf = (nav: string) => [...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
		expect(hrefsOf(tabs)).toEqual(['/', '/record', '/matches', '/ratings', '/players']);
		expect(hrefsOf(side)).toEqual(['/', '/record', '/matches', '/ratings', '/players', '/profile']);
		expect(tabs).toMatch(/>Players(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toContain('lucide-users');
		expect(tabs).not.toMatch(/>Profile(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Ratings(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toContain('lucide-chart-line');
		expect(tabs).toMatch(/>Home(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Record(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Matches(<!--[^>]*-->)*<\/a>/);
		expect(side).toContain('Record a match');
		expect(side).toContain('Players');
	});

	it('drops the navs for account pages (bare) and keeps the top bar at every width', () => {
		const body = render(AppShell, {
			props: { pathname: '/account/login', children, bare: true }
		}).body;
		expect(navs(body)).toHaveLength(0);
		expect(body).toMatch(/<header/);
		expect(body).not.toMatch(/<header[^>]*lg:hidden/);
		expect(body.match(/<main[\s>]/g)).toHaveLength(1);
	});

	it('shows account actions (sign out) in the side nav only, once', () => {
		const account = createRawSnippet(() => ({ render: () => '<button>Sign out</button>' }));
		const body = render(AppShell, { props: { pathname: '/', children, account } }).body;
		expect(body.match(/<button>Sign out<\/button>/g)).toHaveLength(1);
		expect(body.slice(body.indexOf('<header'), body.indexOf('</header>'))).toContain('Sign out');
		expect(shell('/')).not.toContain('Sign out');
	});

	it('names both navs "Main"', () => {
		const found = navs(shell('/'));
		expect(found).toHaveLength(2);
		for (const nav of found) expect(nav).toContain('aria-label="Main"');
	});

	it('marks Players current in both navs on the Players page and on a profile', () => {
		for (const path of ['/players', '/players/P-9HJD-3XKB']) {
			for (const nav of navs(shell(path))) {
				expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
				expect(nav).toMatch(
					/href="\/players"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/players"/
				);
			}
		}
	});

	it('drops the letter spacing on the current tab, so a semibold label still fits', () => {
		const [, tabs] = navs(shell('/'));
		for (const link of tabs.match(/<a [^>]*>/g)!) {
			expect(link).toContain('tracking-wide');
			expect(link).toContain('aria-[current=page]:tracking-normal');
		}
	});

	it('marks the current page with aria-current in both navs', () => {
		for (const nav of navs(shell('/matches/M-7QK2-H9WD-3NFA'))) {
			expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
			expect(nav).toMatch(
				/href="\/matches"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/matches"/
			);
		}
		for (const nav of navs(shell('/account/login'))) {
			expect(nav).not.toContain('aria-current');
			expect(nav).not.toContain('data-active=');
		}
	});

	it('builds the side nav on the Sidebar parts and highlights only the current page', () => {
		const [side] = navs(shell('/matches'));
		const body = shell('/matches');
		expect(body).toMatch(/<header[^>]*>\s*(<!--[^>]*-->)*<div data-slot="sidebar"/);
		expect(side).toContain('data-slot="sidebar-menu"');
		expect(side.match(/data-slot="sidebar-menu-button"/g)).toHaveLength(NAV_ITEMS.length);
		expect(side.match(/data-active=/g)).toHaveLength(1);
		expect(side).toMatch(/data-active="true"[^>]*href="\/matches"/);
	});

	it('shows the top bar and tab bar on mobile and the side nav from 1024px', () => {
		const body = shell('/');
		expect(body).toMatch(/<header[^>]*lg:hidden/);
		expect(body).toMatch(/<nav[^>]*fixed[^>]*lg:hidden/);
		expect(body).toMatch(/<header[^>]*hidden[^>]*lg:block/);
	});

	it('puts the page in one main landmark, with a skip link to it', () => {
		const body = shell('/');
		expect(body).toContain('href="#main"');
		expect(body.match(/<main[\s>]/g)).toHaveLength(1);
		expect(body).toMatch(/<main[^>]*id="main"[^>]*>\s*<h1>Stub<\/h1>/);
	});

	it('puts the side nav, its sign out and its theme toggle inside a banner landmark', () => {
		const body = shell('/');
		const side = body.match(/<header[^>]*lg:block[\s\S]*?<\/header>/)![0];
		expect(side).toContain('<nav');
		expect(side).toContain('aria-label="Switch to');
		expect(body).not.toContain('<aside');
	});

	it('clears landscape notches on the top bar, main and footer', () => {
		const body = shell('/');
		for (const side of ['left', 'right']) {
			expect(
				body.match(
					new RegExp(`max\\(var\\(--spacing-gutter\\),env\\(safe-area-inset-${side}\\)\\)`, 'g')
				)
			).toHaveLength(3);
		}
	});

	it('ends every page with a footer that links to the source code in a new tab', () => {
		for (const body of [
			shell('/'),
			render(AppShell, { props: { pathname: '/account/login', children, bare: true } }).body
		]) {
			expect(body.match(/<footer[\s>]/g)).toHaveLength(1);
			const footer = body.match(/<footer[\s\S]*?<\/footer>/)![0];
			expect(footer).toContain('AGPL-3.0-or-later');
			expect(footer).toMatch(/href="https:\/\/github\.com\/openpickleball\/frontend"/);
			expect(footer).toContain('target="_blank"');
			expect(footer).toContain('rel="noopener"');
			expect(footer).toContain('(opens in a new tab)');
			expect(body.indexOf('</main>')).toBeLessThan(body.indexOf('<footer'));
		}
	});

	it('links the Terms, Privacy and Cookies pages on openpb.org from every footer, in a new tab', () => {
		for (const body of [
			shell('/'),
			render(AppShell, { props: { pathname: '/account/login', children, bare: true } }).body
		]) {
			const footer = body.match(/<footer[\s\S]*?<\/footer>/)![0];
			const links = [...footer.matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a>/g)];
			for (const [name, href] of [
				['Terms', 'https://openpb.org/terms/'],
				['Privacy', 'https://openpb.org/privacy/'],
				['Cookies', 'https://openpb.org/privacy/#cookies']
			]) {
				const link = links.find(([, , text]) => text.trim().startsWith(name));
				expect(link, name).toBeDefined();
				const [, attrs, text] = link!;
				expect(attrs).toContain(`href="${href}"`);
				expect(attrs).toContain('target="_blank"');
				expect(attrs).toContain('rel="noopener"');
				expect(text).toContain('(opens in a new tab)');
			}
		}
	});

	it('keeps a space before "(opens in a new tab)" in every footer link name', () => {
		for (const body of [
			shell('/'),
			render(AppShell, { props: { pathname: '/account/login', children, bare: true } }).body
		]) {
			const footer = body.match(/<footer[\s\S]*?<\/footer>/)![0];
			for (const name of ['View the source code', 'Terms', 'Privacy', 'Cookies']) {
				expect(footer).toMatch(
					new RegExp(`>\\s*${name}<span class="sr-only"> \\(opens in a new tab\\)</span>`)
				);
			}
		}
	});

	it('links to Profile from the top bar, named and sized like the theme toggle', () => {
		const link = profileLink(shell('/'));
		expect(link).toBeDefined();
		expect(link).toContain('href="/profile"');
		expect(link).toContain('size-11');
		expect(link).not.toContain('aria-current');
		expect(topBar(shell('/'))).toContain('lucide-user');
		// The Profile link comes before the theme toggle, which stays at the right edge.
		const bar = topBar(shell('/'));
		expect(bar.indexOf('aria-label="Profile"')).toBeLessThan(bar.indexOf('aria-label="Switch to'));
	});

	it('marks the top bar Profile link current on Profile, its settings and signed-in devices', () => {
		for (const path of ['/profile', '/profile/details', '/account/sessions']) {
			expect(profileLink(shell(path)), path).toContain('aria-current="page"');
		}
		for (const path of ['/', '/players', '/ratings']) {
			expect(profileLink(shell(path)), path).not.toContain('aria-current');
		}
	});

	it('leaves the Profile link out of the top bar on account pages', () => {
		const body = render(AppShell, {
			props: { pathname: '/account/login', children, bare: true }
		}).body;
		expect(body).not.toContain('aria-label="Profile"');
	});

	it('has a theme toggle in the top bar and in the side nav', () => {
		const body = shell('/');
		expect(body.match(/aria-label="Switch to (ivory|black) theme"/g)).toHaveLength(2);
	});
});

describe('AppShell Needs you badge', () => {
	const homeLink = (nav: string) =>
		nav
			.split('<a ')
			.find((link) => link.includes('href="/"'))!
			.split('</a>')[0];

	it('shows the count on Home in the tab bar and the side nav, with the count in its name', () => {
		const body = render(AppShell, { props: { pathname: '/matches', children, needsYou: 2 } }).body;
		for (const nav of navs(body)) {
			const home = homeLink(nav);
			expect(home).toMatch(
				/aria-hidden="true"[^>]*data-testid="needs-you-badge"[^>]*>\s*2\s*<\/span>/
			);
			expect(home).toContain('<span aria-hidden="true">Home</span>');
			expect(home).toContain('<span class="sr-only">Home, 2 need you</span>');
			expect(nav.match(/needs-you-badge/g)).toHaveLength(1);
		}
	});

	it('shows no badge when nothing needs the player', () => {
		expect(shell('/')).not.toContain('needs-you-badge');
		expect(shell('/')).not.toContain('need you');
	});
});

describe('needsYouName', () => {
	const [home, record] = NAV_ITEMS;

	it('names the Home link with the count, starting with its label', () => {
		expect(needsYouName(home, 'Home', 1)).toBe('Home, 1 needs you');
		expect(needsYouName(home, 'Home', 12)).toBe('Home, 12 need you');
	});

	it('leaves the name to the label for no count, or any other item', () => {
		expect(needsYouName(home, 'Home', 0)).toBeNull();
		expect(needsYouName(record, 'Record', 3)).toBeNull();
	});
});

describe('the Events entry, for organizer members only', () => {
	const hrefsOf = (nav: string) => [...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

	it('is in neither nav by default or for a non-member', () => {
		for (const body of [shell('/'), shell('/', false)]) {
			for (const nav of navs(body)) expect(hrefsOf(nav)).not.toContain('/organizer');
			expect(body).not.toContain('Events');
		}
	});

	it('is in both navs for a member: last in the tab bar, before Profile in the side nav', () => {
		const [side, tabs] = navs(shell('/', true));
		expect(hrefsOf(side)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/players',
			'/organizer',
			'/profile'
		]);
		expect(hrefsOf(tabs)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/players',
			'/organizer'
		]);
		expect(tabs).toMatch(/>Events(<!--[^>]*-->)*<\/a>/);
	});

	it('lays the tab bar out in as many columns as it has entries', () => {
		const [, five] = navs(shell('/'));
		const [, six] = navs(shell('/', true));
		expect(five).toContain('grid-cols-5');
		expect(five).not.toContain('grid-cols-6');
		expect(six).toContain('grid-cols-6');
		expect(six).not.toContain('grid-cols-5');
	});

	it('marks Events current on the organizer page', () => {
		for (const nav of navs(shell('/organizer', true))) {
			expect(nav).toMatch(/href="\/organizer"[^>]*aria-current="page"/);
		}
	});

	it('navItems adds Events only for a member', () => {
		expect(navItems(false)).toEqual(NAV_ITEMS);
		expect(navItems(true).map((item) => item.href)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/players',
			'/organizer',
			'/profile'
		]);
	});

	it('tabItems leaves Profile out, so Events takes its place', () => {
		expect(tabItems(false).map((item) => item.href)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/players'
		]);
		expect(tabItems(true).map((item) => item.href)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/players',
			'/organizer'
		]);
		expect(PROFILE_ITEM.href).toBe('/profile');
		expect(NAV_ITEMS).toContain(PROFILE_ITEM);
	});
});
