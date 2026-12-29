import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import AppShell from './app-shell.svelte';
import {
	NAV_ITEMS,
	SETTINGS_ITEM,
	accountCurrent,
	NOTIFICATIONS_HREF,
	ORGANIZE_ITEM,
	bellName,
	isCurrent,
	navItems
} from './nav.js';

const children = createRawSnippet(() => ({ render: () => '<h1>Stub</h1>' }));

const ACCOUNT = { name: 'Tamsin Vale', initials: 'TV', signOut: () => {} };

function shell(pathname: string, organize?: boolean) {
	return render(AppShell, { props: { pathname, children, organize, account: ACCOUNT } }).body;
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
	const [home, record, players] = NAV_ITEMS;
	const settings = SETTINGS_ITEM;
	const bell = { href: NOTIFICATIONS_HREF };

	it('matches Home on / and on the old profile addresses, not on Notifications', () => {
		for (const path of ['/', '/profile', '/profile/ratings']) {
			expect(isCurrent(home, path), path).toBe(true);
		}
		expect(isCurrent(home, '/notifications')).toBe(false);
		expect(isCurrent(home, '/record')).toBe(false);
		expect(isCurrent(home, '/profiles')).toBe(false);
		expect(isCurrent(home, '/matches')).toBe(false);
	});

	it('matches a page and the pages under it', () => {
		expect(isCurrent(record, '/record')).toBe(true);
		expect(isCurrent(record, '/recordx')).toBe(false);
		expect(isCurrent(record, '/matches')).toBe(false);
	});

	it('matches Players on the Players page and a player profile', () => {
		for (const path of ['/players', '/players/P-9HJD-3XKB']) {
			expect(isCurrent(players, path), path).toBe(true);
		}
		expect(isCurrent(players, '/playersx')).toBe(false);
	});

	it("marks Home on the player's own Insights page, and Players on another player's", () => {
		const own = 'P-9HJD-3XKB';
		for (const path of [`/players/${own}/insights`, `/players/${own.toLowerCase()}/insights`]) {
			expect(isCurrent(home, path, own), path).toBe(true);
			expect(isCurrent(players, path, own), path).toBe(false);
		}
		// Its Rating history, Partners, Check your chance and Season recap pages belong to the same item.
		expect(isCurrent(home, `/players/${own}/insights/chance`, own)).toBe(true);
		expect(isCurrent(players, `/players/${own}/insights/chance`, own)).toBe(false);
		expect(isCurrent(home, `/players/${own}/insights/chance/teams`, own)).toBe(true);
		expect(isCurrent(players, `/players/${own}/insights/chance/teams`, own)).toBe(false);
		expect(isCurrent(home, `/players/${own}/insights/recap`, own)).toBe(true);
		expect(isCurrent(players, `/players/${own}/insights/recap`, own)).toBe(false);
		for (const page of ['month', 'events/E-SEED-0001']) {
			const path = `/players/${own}/insights/recap/${page}`;
			expect(isCurrent(home, path, own), path).toBe(true);
			expect(isCurrent(players, path, own), path).toBe(false);
			const other = `/players/P-4RWN-8TQX/insights/recap/${page}`;
			expect(isCurrent(home, other, own), other).toBe(false);
			expect(isCurrent(players, other, own), other).toBe(true);
		}
		expect(isCurrent(home, `/players/${own}/insights/history`, own)).toBe(true);
		expect(isCurrent(players, `/players/${own}/insights/history`, own)).toBe(false);
		expect(isCurrent(home, `/players/${own}/insights/partners`, own)).toBe(true);
		expect(isCurrent(players, `/players/${own}/insights/partners`, own)).toBe(false);
		expect(isCurrent(players, `/players/P-4RWN-8TQX/insights/partners`, own)).toBe(true);
		expect(isCurrent(home, `/players/P-4RWN-8TQX/insights/partners`, own)).toBe(false);
		const other = '/players/P-4RWN-8TQX/insights';
		expect(isCurrent(home, other, own)).toBe(false);
		expect(isCurrent(players, other, own)).toBe(true);
		// Without your code (not known yet), every player's page is under Players.
		expect(isCurrent(home, `/players/${own}/insights`)).toBe(false);
		expect(isCurrent(players, `/players/${own}/insights`)).toBe(true);
		// The compare page is another player's page, so it is under Players and never Home.
		const compare = '/players/P-4RWN-8TQX/compare';
		expect(isCurrent(players, compare, own)).toBe(true);
		expect(isCurrent(home, compare, own)).toBe(false);
		// Your profile page itself stays under Players.
		expect(isCurrent(players, `/players/${own}`, own)).toBe(true);
		expect(isCurrent(home, `/players/${own}`, own)).toBe(false);
	});

	it("marks Home on the player's own match list, and Players on another player's", () => {
		const own = 'P-9HJD-3XKB';
		for (const path of [`/players/${own}/matches`, `/players/${own.toLowerCase()}/matches`]) {
			expect(isCurrent(home, path, own), path).toBe(true);
			expect(isCurrent(players, path, own), path).toBe(false);
		}
		const other = '/players/P-4RWN-8TQX/matches';
		expect(isCurrent(home, other, own)).toBe(false);
		expect(isCurrent(players, other, own)).toBe(true);
		// Without your code (the preview), the list is under Players too.
		expect(isCurrent(home, `/players/${own}/matches`)).toBe(false);
	});

	it('marks Home on the Community page, which your own Insights links to', () => {
		expect(isCurrent(home, '/insights/community')).toBe(true);
		for (const item of [record, players, settings]) {
			expect(isCurrent(item, '/insights/community'), item.href).toBe(false);
		}
		expect(isCurrent(home, '/insights/communityx')).toBe(false);
	});

	it('marks nothing on Matches, Ratings and Rating history', () => {
		for (const path of ['/matches', '/matches/M-7QK2-H9WD-3NFA', '/ratings', '/ratings/history']) {
			for (const item of NAV_ITEMS)
				expect(isCurrent(item, path), `${item.href} on ${path}`).toBe(false);
		}
	});

	it('matches nothing on account pages', () => {
		for (const item of NAV_ITEMS) expect(isCurrent(item, '/account/login')).toBe(false);
	});

	it('marks Settings on /settings and on the settings pages, Profile details among them', () => {
		for (const path of [
			'/settings',
			'/profile/security',
			'/profile/two-factor',
			'/profile/passkeys',
			'/profile/privacy',
			'/profile/connected-apps',
			'/profile/data',
			'/community-stats',
			'/account/sessions'
		]) {
			expect(isCurrent(settings, path), path).toBe(true);
			expect(accountCurrent(path), path).toBe(true);
			for (const item of [home, record, players]) {
				expect(isCurrent(item, path), `${item.href} on ${path}`).toBe(false);
			}
		}
		expect(isCurrent(settings, '/profile/details')).toBe(true);
		expect(accountCurrent('/profile/details')).toBe(true);
		for (const item of [home, record, players]) {
			expect(isCurrent(item, '/profile/details')).toBe(false);
		}
		expect(isCurrent(settings, '/account/sessionsx')).toBe(false);
		expect(isCurrent(settings, '/settingsx')).toBe(false);
		expect(accountCurrent('/players')).toBe(false);
	});

	it('marks Settings, not Organize, on "Become an organizer" and "Create a club"', () => {
		for (const path of ['/organizer/new', '/clubs/new']) {
			expect(isCurrent(settings, path), path).toBe(true);
			expect(isCurrent(ORGANIZE_ITEM, path), path).toBe(false);
		}
	});

	it("marks Organize on its own pages and on a club's admin pages", () => {
		for (const page of ['manage', 'admins', 'organizers', 'manage/']) {
			const path = `/clubs/C-TEST-0001/${page}`;
			expect(isCurrent(ORGANIZE_ITEM, path), path).toBe(true);
			expect(isCurrent(settings, path), path).toBe(false);
		}
		expect(isCurrent(ORGANIZE_ITEM, '/organizer')).toBe(true);
		expect(isCurrent(ORGANIZE_ITEM, '/organizer/events/E-SEED-0001')).toBe(true);
		expect(isCurrent(ORGANIZE_ITEM, '/organizer/platforms/G-K7MQ-2RD4')).toBe(true);
		expect(isCurrent(ORGANIZE_ITEM, '/organizer/members/G-K7MQ-2RD4')).toBe(true);
		expect(isCurrent(settings, '/organizer')).toBe(false);
	});

	it("marks Home on a club's own page, and nothing else", () => {
		for (const path of ['/clubs/C-TEST-0001', '/clubs/C-TEST-0001/', '/clubs/news']) {
			expect(isCurrent(home, path), path).toBe(true);
			for (const item of [record, players, ORGANIZE_ITEM, settings]) {
				expect(isCurrent(item, path), `${item.href} on ${path}`).toBe(false);
			}
		}
		for (const path of ['/clubs/new', '/clubs/new/', '/clubs/C-TEST-0001/manage']) {
			expect(isCurrent(home, path), path).toBe(false);
		}
	});

	it('marks nothing on an address near those of a club', () => {
		for (const path of [
			'/clubs',
			'/clubs/',
			'/clubs/C-TEST-0001/managers',
			'/clubs/invites/a-made-up-key',
			'/clubsx/C-TEST-0001',
			'/clubsx/C-TEST-0001/manage'
		]) {
			for (const item of [home, record, players, ORGANIZE_ITEM, settings]) {
				expect(isCurrent(item, path), `${item.href} on ${path}`).toBe(false);
			}
		}
	});

	it('marks the bell on Notifications only', () => {
		expect(isCurrent(bell, '/notifications')).toBe(true);
		expect(isCurrent(bell, '/')).toBe(false);
	});
});

describe('AppShell', () => {
	it('lists Home, Record a match and Players in the side nav, with no Settings item', () => {
		const [side] = navs(shell('/'));
		const hrefs = [...side.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
		expect(hrefs).toEqual(['/', '/record', '/players']);
		expect(side).toContain('Record a match');
		for (const gone of ['Notifications', 'Matches', 'Ratings', 'Profile']) {
			expect(side).not.toContain(gone);
		}
	});

	it('puts Home, Record, Players and an Account tab in the tab bar', () => {
		const [, tabs] = navs(shell('/'));
		const hrefs = [...tabs.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
		expect(hrefs).toEqual(['/', '/record', '/players']);
		for (const label of ['Home', 'Record', 'Players']) {
			expect(tabs).toMatch(new RegExp(`>${label}</span></a>`));
		}
		// Account is the last tab: a button with the initials, named "Account", closed at first.
		const tab = tabs.match(/<button[^>]*data-testid="account-tab"[^>]*>[\s\S]*?<\/button>/)![0];
		expect(tab).toContain('sr-only">Account</span>');
		expect(tab).toMatch(/aria-haspopup="dialog"/);
		expect(tab).toMatch(/aria-expanded="false"/);
		expect(tab).toContain('TV');
		for (const gone of ['Menu', 'Matches', 'Ratings', 'Rankings', 'Profile']) {
			expect(tabs).not.toContain(gone);
		}
		expect(tabs).toContain('grid-cols-4');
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

	it('shows the account menu button in the side nav only, once, and none without an account', () => {
		const body = shell('/');
		expect(body.match(/data-testid="account-button"/g)).toHaveLength(1);
		const side = body.match(/<header[^>]*lg:block[\s\S]*?<\/header>/)![0];
		expect(side).toContain('data-testid="account-button"');
		const without = render(AppShell, { props: { pathname: '/', children } }).body;
		expect(without).not.toContain('account-button');
		expect(without).not.toContain('account-tab');
		expect(navs(without)[1]).toContain('grid-cols-3');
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
			expect(tabs.match(/aria-current="page"/g)).toHaveLength(1);
			expect(tabs).toMatch(/href="\/players"[^>]*aria-current="page"/);
		}
	});

	it('marks no nav item on Notifications', () => {
		for (const nav of navs(shell('/notifications'))) {
			expect(nav).not.toContain('aria-current="page"');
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
		for (const nav of navs(shell('/players/P-9HJD-3XKB'))) {
			expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
			expect(nav).toMatch(
				/href="\/players"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/players"/
			);
		}
		for (const nav of navs(shell('/account/login'))) {
			expect(nav).not.toContain('aria-current');
			expect(nav).not.toContain('data-active=');
		}
	});

	it('marks nothing current in the navs on a Matches page', () => {
		for (const nav of navs(shell('/matches/M-7QK2-H9WD-3NFA'))) {
			expect(nav).not.toContain('aria-current');
		}
	});

	it('builds the side nav on the Sidebar parts and highlights only the current page', () => {
		const [side] = navs(shell('/record'));
		const body = shell('/record');
		expect(body).toMatch(/<header[^>]*>\s*(<!--[^>]*-->)*<div data-slot="sidebar"/);
		expect(side).toContain('data-slot="sidebar-menu"');
		expect(side.match(/data-slot="sidebar-menu-button"/g)).toHaveLength(navItems(false).length);
		expect(side.match(/data-active=/g)).toHaveLength(1);
		expect(side).toMatch(/data-active="true"[^>]*href="\/record"/);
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
		// Svelte's empty comment markers (the Simple view button's block) may come before the page.
		expect(body).toMatch(/<main[^>]*id="main"[^>]*>\s*(<!--[^>]*-->\s*)*<h1>Stub<\/h1>/);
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

	it('has no Profile link in the top bar', () => {
		expect(topBar(shell('/'))).not.toContain('href="/profile"');
	});

	it('has a theme toggle in the top bar and in the side nav', () => {
		const body = shell('/');
		expect(body.match(/aria-label="Switch to (ivory|black) theme"/g)).toHaveLength(2);
	});
});

describe('the bell and the Needs you count', () => {
	/** The side nav's logo row: the header's first block, before the nav. */
	const logoRow = (body: string) => {
		const side = body.match(/<header[^>]*lg:block[\s\S]*?<\/header>/)![0];
		return side.slice(0, side.indexOf('<nav'));
	};

	it('shows the count on the bell, not on Home, in the top bar and the side nav', () => {
		const body = render(AppShell, { props: { pathname: '/matches', children, needsYou: 2 } }).body;
		const bells = body.match(/<a[^>]*data-testid="notifications-bell"[\s\S]*?<\/a>/g) ?? [];
		expect(bells).toHaveLength(2);
		for (const bell of bells) {
			expect(bell).toContain('aria-label="Notifications, 2 need you"');
			expect(bell).toMatch(/data-testid="needs-you-badge"[^>]*>\s*2\s*<\/span>/);
			expect(bell).not.toContain('unread-dot');
		}
		for (const nav of navs(body)) expect(nav).not.toContain('needs-you-badge');
		expect(topBar(body)).toContain('needs-you-badge');
		expect(logoRow(body)).toContain('needs-you-badge');
	});

	it('shows a dot, not a number, when only notifications are unread', () => {
		const body = render(AppShell, { props: { pathname: '/', children, unread: true } }).body;
		const bells = body.match(/<a[^>]*data-testid="notifications-bell"[\s\S]*?<\/a>/g) ?? [];
		expect(bells).toHaveLength(2);
		for (const bell of bells) {
			expect(bell).toContain('aria-label="Notifications, unread"');
			expect(bell).toContain('data-testid="unread-dot"');
			expect(bell).not.toContain('needs-you-badge');
		}
		expect(body.match(/unread-dot/g)).toHaveLength(2);
	});

	it('shows the count and says unread when both apply', () => {
		const body = render(AppShell, {
			props: { pathname: '/', children, needsYou: 3, unread: true }
		}).body;
		expect(body).toContain('aria-label="Notifications, 3 need you, unread"');
		expect(body.match(/needs-you-badge/g)).toHaveLength(2);
		expect(body).not.toContain('unread-dot');
	});

	it('shows no badge and no dot when there is nothing', () => {
		const body = shell('/');
		expect(body).not.toContain('needs-you-badge');
		expect(body).not.toContain('unread-dot');
		expect(body).not.toContain('need you');
		expect(body.match(/aria-label="Notifications"/g)).toHaveLength(2);
	});

	it('puts the bell alone at the right end of the side nav logo row', () => {
		const row = logoRow(shell('/'));
		expect(row.match(/data-testid="notifications-bell"/g)).toHaveLength(1);
		expect(row).toContain('OPEN');
		expect(row).not.toContain('aria-label="Switch to');
		expect(row).not.toContain('Send feedback');
	});

	it('names the bell with the count and unread state', () => {
		expect(bellName(0, false)).toBe('Notifications');
		expect(bellName(1, false)).toBe('Notifications, 1 needs you');
		expect(bellName(12, false)).toBe('Notifications, 12 need you');
		expect(bellName(0, true)).toBe('Notifications, unread');
		expect(bellName(2, true)).toBe('Notifications, 2 need you, unread');
	});

	it('marks the bell current on the Notifications page', () => {
		expect(topBar(shell('/notifications'))).toContain('aria-current="page"');
		expect(topBar(shell('/'))).not.toContain('aria-current="page"');
		expect(topBar(shell('/matches'))).not.toContain('aria-current="page"');
		expect(logoRow(shell('/notifications'))).toContain('aria-current="page"');
		expect(logoRow(shell('/'))).not.toContain('aria-current="page"');
	});

	it('has no bell on the account pages', () => {
		const body = render(AppShell, {
			props: { pathname: '/account/login', children, bare: true, unread: true, needsYou: 2 }
		}).body;
		expect(body).not.toContain('/notifications');
	});
});

describe('the side nav foot', () => {
	const foot = () => {
		const side = shell('/').match(/<header[^>]*lg:block[\s\S]*?<\/header>/)![0];
		return side.slice(side.lastIndexOf('</nav>'));
	};

	it('has the account button on the left and the theme icon button on the right', () => {
		const html = foot();
		const account = html.indexOf('data-testid="account-button"');
		const theme = html.indexOf('aria-label="Switch to');
		expect(account).toBeGreaterThan(-1);
		expect(account).toBeLessThan(theme);
		expect(html).toContain('Tamsin Vale');
		expect(html).toContain('TV');
		// Sign out and feedback are in the menu now, not icon buttons here. The menu is closed.
		expect(html).not.toContain('data-testid="feedback-icon"');
		expect(html).not.toContain('aria-label="Send feedback"');
		expect(html).not.toContain('Sign out');
		expect(html).not.toContain('>Theme<');
	});

	it('names the account button and says it opens a menu, with no chevron', () => {
		const button = foot().match(/<button[^>]*data-testid="account-button"[^>]*>/)![0];
		expect(foot()).toContain('Tamsin Vale<span class="sr-only">, account menu</span>');
		expect(button).toContain('aria-haspopup="menu"');
		expect(button).toContain('aria-expanded="false"');
		expect(foot()).not.toContain('lucide-chevron');
	});

	it('looks current on Settings pages and on Profile details, and on no other page', () => {
		const button = (path: string) =>
			(shell(path).match(/<button[^>]*data-testid="account-button"[^>]*>/) ?? [''])[0];
		for (const path of ['/settings', '/profile/privacy', '/account/sessions', '/profile/details']) {
			expect(button(path), path).toMatch(/ data-current(=| |>)/);
		}
		for (const path of ['/', '/players', '/record', '/notifications']) {
			expect(button(path), path).not.toMatch(/ data-current(=| |>)/);
		}
	});
});

describe('the Organize entry, for organizer members and club admins only', () => {
	const hrefsOf = (nav: string) => [...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

	it('is in neither nav by default or for anyone else', () => {
		for (const body of [shell('/'), shell('/', false)]) {
			for (const nav of navs(body)) expect(hrefsOf(nav)).not.toContain('/organizer');
			expect(body).not.toContain('Organize');
		}
	});

	it('is the last entry of the side nav and the last page tab', () => {
		const [side, tabs] = navs(shell('/', true));
		expect(hrefsOf(side)).toEqual(['/', '/record', '/players', '/organizer']);
		expect(hrefsOf(tabs)).toEqual(['/', '/record', '/players', '/organizer']);
		expect(side).toMatch(/Organize\s*<\/a>/);
		expect(tabs).toMatch(/>Organize<\/span><\/a>/);
		expect(tabs).toContain('grid-cols-5');
		expect(tabs).not.toContain('grid-cols-4');
	});

	it("is current on its page and on a club's admin pages in both navs", () => {
		for (const path of [
			'/organizer',
			'/clubs/C-TEST-0001/manage',
			'/clubs/C-TEST-0001/organizers'
		]) {
			for (const nav of navs(shell(path, true))) {
				expect(nav, path).toMatch(/href="\/organizer"[^>]*aria-current="page"/);
			}
		}
	});

	it('navItems adds it only when asked', () => {
		expect(navItems(false)).toEqual(NAV_ITEMS);
		expect(navItems(true).map((item) => item.href)).toEqual([
			'/',
			'/record',
			'/players',
			'/organizer'
		]);
	});
});

describe('the Account tab', () => {
	const tab = (body: string) => body.match(/<button[^>]*data-testid="account-tab"[^>]*>/)![0];
	const current = / data-current(=| |>)/;

	it('looks current on Settings pages and Profile details', () => {
		for (const path of [
			'/settings',
			'/profile/security',
			'/profile/details',
			'/account/sessions'
		]) {
			expect(tab(shell(path)), path).toMatch(current);
		}
		expect(tab(shell('/organizer/new', true))).toMatch(current);
		expect(tab(shell('/clubs/new', true))).toMatch(current);
	});

	it('does not look current on the pages with a tab, or on Organize', () => {
		for (const path of ['/', '/record', '/players', '/notifications', '/matches']) {
			expect(tab(shell(path)), path).not.toMatch(current);
		}
		expect(tab(shell('/organizer', true))).not.toMatch(current);
		expect(tab(shell('/clubs/C-TEST-0001/manage', true))).not.toMatch(current);
	});
});
