import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import AppShell from './app-shell.svelte';
import { NAV_ITEMS, isCurrent, navItems, needsYouName } from './nav.js';

const children = createRawSnippet(() => ({ render: () => '<h1>Stub</h1>' }));

function shell(pathname: string, organizer?: boolean) {
	return render(AppShell, { props: { pathname, children, organizer } }).body;
}

/** The markup of the nav landmark that starts at the nth `<nav`. */
function navs(body: string): string[] {
	return body.match(/<nav[\s\S]*?<\/nav>/g) ?? [];
}

describe('isCurrent', () => {
	const [home, record, matches, ratings, profile] = NAV_ITEMS;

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

	it('matches nothing on account pages', () => {
		for (const item of NAV_ITEMS) expect(isCurrent(item, '/account/login')).toBe(false);
	});

	it('marks Profile on the signed-in devices page, a settings page under it', () => {
		expect(isCurrent(profile, '/account/sessions')).toBe(true);
		for (const item of [home, record, matches, ratings]) {
			expect(isCurrent(item, '/account/sessions')).toBe(false);
		}
		expect(isCurrent(profile, '/account/sessionsx')).toBe(false);
	});
});

describe('AppShell', () => {
	it('lists Home, Record, Matches, Ratings and Profile in the tab bar and the side nav', () => {
		const [side, tabs] = [shell('/')].flatMap(navs);
		for (const nav of [side, tabs]) {
			const hrefs = [...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
			expect(hrefs).toEqual(['/', '/record', '/matches', '/ratings', '/profile']);
		}
		expect(tabs).toMatch(/>Ratings(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toContain('lucide-chart-line');
		expect(tabs).toMatch(/>Home(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Record(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Matches(<!--[^>]*-->)*<\/a>/);
		expect(tabs).toMatch(/>Profile(<!--[^>]*-->)*<\/a>/);
		expect(side).toContain('Record a match');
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

	it('is in both navs for a member, before Profile', () => {
		const [side, tabs] = navs(shell('/', true));
		for (const nav of [side, tabs]) {
			expect(hrefsOf(nav)).toEqual([
				'/',
				'/record',
				'/matches',
				'/ratings',
				'/organizer',
				'/profile'
			]);
		}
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
			'/organizer',
			'/profile'
		]);
	});
});
