import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import AppShell from './app-shell.svelte';
import {
	NAV_ITEMS,
	NOTIFICATIONS_ITEM,
	TAB_ITEMS,
	isCurrent,
	menuItems,
	navItems,
	needsYouName,
	notificationsName,
	sideNavItems
} from './nav.js';

const children = createRawSnippet(() => ({ render: () => '<h1>Stub</h1>' }));

function shell(pathname: string, organizer?: boolean) {
	return render(AppShell, { props: { pathname, children, organizer } }).body;
}

/** The phone's top bar: the header hidden from 1024px. */
function topBar(body: string): string {
	return body.match(/<header[^>]*lg:hidden[\s\S]*?<\/header>/)?.[0] ?? '';
}

/** The markup of the nav landmark that starts at the nth `<nav`. */
function navs(body: string): string[] {
	return body.match(/<nav[\s\S]*?<\/nav>/g) ?? [];
}

describe('isCurrent', () => {
	const [home, record, matches, ratings, rankings, players, profile, settings] = NAV_ITEMS;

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

	it('matches Rankings on /rankings only, and not Ratings', () => {
		expect(isCurrent(rankings, '/rankings')).toBe(true);
		expect(isCurrent(rankings, '/ratings')).toBe(false);
		expect(isCurrent(ratings, '/rankings')).toBe(false);
		expect(isCurrent(rankings, '/rankingsx')).toBe(false);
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

	it('marks Settings on /settings and on the settings pages under Profile and Account', () => {
		for (const path of [
			'/settings',
			'/profile/security',
			'/profile/two-factor',
			'/profile/privacy',
			'/profile/data',
			'/account/sessions'
		]) {
			expect(isCurrent(settings, path), path).toBe(true);
			expect(isCurrent(profile, path), path).toBe(false);
			for (const item of [home, record, matches, ratings, rankings, players]) {
				expect(isCurrent(item, path), `${item.href} on ${path}`).toBe(false);
			}
		}
		expect(isCurrent(settings, '/account/sessionsx')).toBe(false);
		expect(isCurrent(settings, '/settingsx')).toBe(false);
	});

	it('marks Profile on /profile and on Profile details, and not Settings', () => {
		for (const path of ['/profile', '/profile/details']) {
			expect(isCurrent(profile, path), path).toBe(true);
			expect(isCurrent(settings, path), path).toBe(false);
		}
		expect(isCurrent(profile, '/account/sessionsx')).toBe(false);
	});

	it('marks Settings, not Events, on "Become an organizer", and Events on its own pages', () => {
		const events = { href: '/organizer', label: 'Events' } as (typeof NAV_ITEMS)[number];
		expect(isCurrent(settings, '/organizer/new')).toBe(true);
		expect(isCurrent(events, '/organizer/new')).toBe(false);
		expect(isCurrent(events, '/organizer')).toBe(true);
		expect(isCurrent(events, '/organizer/events/E-SEED-0001')).toBe(true);
		expect(isCurrent(settings, '/organizer')).toBe(false);
	});
});

describe('AppShell', () => {
	it('lists every page in the side nav: Home, Notifications, Record, Matches, Ratings, Rankings, Players, Profile, Settings', () => {
		const [side] = navs(shell('/'));
		const hrefs = [...side.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
		expect(hrefs).toEqual([
			'/',
			'/notifications',
			'/record',
			'/matches',
			'/ratings',
			'/rankings',
			'/players',
			'/profile',
			'/settings'
		]);
		expect(side).toContain('Record a match');
		expect(side).toContain('Players');
	});

	it('puts Home, Record, Matches, Ratings and a Menu button in the tab bar', () => {
		const [, tabs] = navs(shell('/'));
		const hrefs = [...tabs.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
		expect(hrefs).toEqual(['/', '/record', '/matches', '/ratings']);
		for (const label of ['Home', 'Record', 'Matches', 'Ratings']) {
			expect(tabs).toMatch(new RegExp(`>${label}(<!--[^>]*-->)*</a>`));
		}
		expect(tabs).toContain('lucide-chart-line');
		// Menu is the fifth item: a button that opens the sheet, closed on the first render.
		const menu = tabs.match(/<button[^>]*data-testid="menu-button"[^>]*>[\s\S]*?<\/button>/)![0];
		expect(menu).toMatch(/aria-haspopup="dialog"/);
		expect(menu).toMatch(/aria-expanded="false"/);
		expect(menu).toContain('lucide-menu');
		expect(menu).toMatch(/>\s*Menu\s*(<!--[^>]*-->)*<\/button>/);
		expect(tabs).not.toContain('Players');
		expect(tabs).not.toContain('Rankings');
		expect(tabs).not.toContain('Profile');
		expect(tabs).toContain('grid-cols-5');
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

	it('marks Players current in the side nav on the Players page and on a profile', () => {
		for (const path of ['/players', '/players/P-9HJD-3XKB']) {
			const [side, tabs] = navs(shell(path));
			expect(side.match(/aria-current="page"/g)).toHaveLength(1);
			expect(side).toMatch(/href="\/players"[^>]*aria-current="page"/);
			expect(tabs).not.toContain('aria-current="page"');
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
		expect(side.match(/data-slot="sidebar-menu-button"/g)).toHaveLength(sideNavItems(false).length);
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

	it('has no Profile link in the top bar: Profile is in the Menu sheet', () => {
		expect(topBar(shell('/'))).not.toContain('href="/profile"');
		expect(topBar(shell('/profile'))).not.toContain('aria-current');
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

	it('is in the side nav for a member, before Profile and Settings, and never in the tab bar', () => {
		const [side, tabs] = navs(shell('/', true));
		expect(hrefsOf(side)).toEqual([
			'/',
			'/notifications',
			'/record',
			'/matches',
			'/ratings',
			'/rankings',
			'/players',
			'/organizer',
			'/profile',
			'/settings'
		]);
		expect(hrefsOf(tabs)).toEqual(['/', '/record', '/matches', '/ratings']);
		expect(tabs).toContain('grid-cols-5');
		expect(tabs).not.toContain('grid-cols-6');
	});

	it('marks Events current on the organizer page in the side nav', () => {
		const [side] = navs(shell('/organizer', true));
		expect(side).toMatch(/href="\/organizer"[^>]*aria-current="page"/);
	});

	it('navItems adds Events only for a member', () => {
		expect(navItems(false)).toEqual(NAV_ITEMS);
		expect(navItems(true).map((item) => item.href)).toEqual([
			'/',
			'/record',
			'/matches',
			'/ratings',
			'/rankings',
			'/players',
			'/organizer',
			'/profile',
			'/settings'
		]);
	});
});

describe('the phone Menu', () => {
	const menuButton = (body: string) =>
		body.match(/<button[^>]*data-testid="menu-button"[^>]*>/)![0];
	const current = / data-current(=| |>)/;

	it('splits the nav: four tabs, and the rest in the menu in side nav order', () => {
		expect(TAB_ITEMS.map((item) => item.href)).toEqual(['/', '/record', '/matches', '/ratings']);
		expect(menuItems(false).map((item) => item.href)).toEqual([
			'/rankings',
			'/players',
			'/profile',
			'/settings'
		]);
		expect(menuItems(true).map((item) => item.href)).toEqual([
			'/rankings',
			'/players',
			'/organizer',
			'/profile',
			'/settings'
		]);
		for (const organizer of [false, true]) {
			const split = [...TAB_ITEMS, ...menuItems(organizer)].map((item) => item.href);
			expect(split).toEqual(navItems(organizer).map((item) => item.href));
		}
	});

	it('looks current on a page in the menu: Rankings, Players, Profile, its settings pages and Events', () => {
		for (const [path, organizer] of [
			['/rankings', false],
			['/players', false],
			['/players/P-9HJD-3XKB', false],
			['/profile', false],
			['/profile/security', false],
			['/profile/details', false],
			['/settings', false],
			['/account/sessions', false],
			['/organizer', true],
			['/organizer/events/E-1234', true]
		] as const) {
			expect(menuButton(shell(path, organizer)), path).toMatch(current);
		}
	});

	it('does not look current on a tab page, or on Events for a non-member', () => {
		for (const path of ['/', '/record', '/matches', '/ratings']) {
			expect(menuButton(shell(path, true)), path).not.toMatch(current);
		}
		expect(menuButton(shell('/organizer', false))).not.toMatch(current);
	});

	it('drops the letter spacing when current, like a tab', () => {
		expect(menuButton(shell('/'))).toContain('data-current:tracking-normal');
	});
});

describe('Notifications in the shell', () => {
	function withUnread(unread: boolean, pathname = '/') {
		return render(AppShell, { props: { pathname, children, unread, needsYou: 2 } }).body;
	}

	it('puts Notifications right after Home in the side nav only', () => {
		expect(sideNavItems(false).map((item) => item.href)).toEqual([
			'/',
			'/notifications',
			...navItems(false)
				.slice(1)
				.map((item) => item.href)
		]);
		expect(sideNavItems(true)[1]).toBe(NOTIFICATIONS_ITEM);
		expect(TAB_ITEMS).not.toContain(NOTIFICATIONS_ITEM);
		expect(menuItems(true)).not.toContain(NOTIFICATIONS_ITEM);
		expect(isCurrent(NOTIFICATIONS_ITEM, '/notifications')).toBe(true);
		expect(isCurrent(NOTIFICATIONS_ITEM, '/')).toBe(false);
	});

	it('names the link "Notifications, unread" while one is unread', () => {
		expect(notificationsName(true)).toBe('Notifications, unread');
		expect(notificationsName(false)).toBe('Notifications');
	});

	it('shows a dot on the bell and on the side nav item, and never a second number', () => {
		const body = withUnread(true);
		const bar = topBar(body);
		expect(bar).toMatch(/href="\/notifications"/);
		expect(bar).toContain('aria-label="Notifications, unread"');
		expect(bar).toContain('data-testid="unread-dot"');
		const [side, tabs] = navs(body);
		expect(side.match(/data-testid="unread-dot"/g)).toHaveLength(1);
		expect(side).toContain('Notifications, unread');
		// The one number is Home's "Needs you", once in each nav.
		expect(side.match(/data-testid="needs-you-badge"/g)).toHaveLength(1);
		expect(tabs.match(/data-testid="needs-you-badge"/g)).toHaveLength(1);
		expect(tabs).not.toContain('/notifications');
		expect(tabs).not.toContain('unread-dot');
	});

	it('shows no dot when nothing is unread', () => {
		const body = withUnread(false);
		expect(body).not.toContain('unread-dot');
		expect(topBar(body)).toContain('aria-label="Notifications"');
	});

	it('marks the bell current on the Notifications page', () => {
		expect(topBar(withUnread(false, '/notifications'))).toContain('aria-current="page"');
		expect(topBar(withUnread(false, '/'))).not.toContain('aria-current="page"');
	});

	it('has no bell on the account pages', () => {
		const body = render(AppShell, {
			props: { pathname: '/account/login', children, bare: true, unread: true }
		}).body;
		expect(body).not.toContain('/notifications');
	});
});
