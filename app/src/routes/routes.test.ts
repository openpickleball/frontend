import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import { isRedirect } from '@sveltejs/kit';
import { ROUTES, buildCode } from '#lib/domain/index.js';
import { load as oldProfileRatings } from './profile/ratings/+page.js';
import { load as oldProfile } from './profile/+page.js';
import { load as oldRatings } from './ratings/+page.js';
import appHtml from '../app.html?raw';
import themeScript from '../../static/theme.js?raw';

// Every route page, keyed by its path under src/routes. A `+page@.svelte` resets its layouts,
// as the signed-in devices page does.
const pages = import.meta.glob<{ default: Component }>(
	['./**/+page.svelte', './**/+page@*.svelte'],
	{
		eager: true
	}
);

const expected: Record<string, string> = {
	'./record/+page.svelte': 'Record a match',
	'./matches/+page.svelte': 'Matches',
	'./players/[code]/matches/+page.svelte': 'Matches',
	'./matches/[code]/+page.svelte': 'Match',
	'./matches/[code]/correct/+page.svelte': 'Correct the score',
	'./matches/[code]/settle/+page.svelte': 'Correct the score',
	'./notifications/+page.svelte': 'Notifications',
	'./settings/+page.svelte': 'Settings',
	'./simple-view/+page.svelte': 'Simple view is on',
	'./help/+page.svelte': 'Get help',
	'./profile/two-factor/+page.svelte': 'Two-factor authentication',
	'./profile/passkeys/+page.svelte': 'Passkeys',
	'./profile/details/+page.svelte': 'Profile details',
	'./profile/privacy/+page.svelte': 'Profile visibility',
	'./profile/security/+page.svelte': 'Password and security',
	'./profile/connected-apps/+page.svelte': 'Connected apps',
	'./profile/data/+page.svelte': 'Copy of your data',
	'./community-stats/+page.svelte': 'How community stats work',
	'./insights/community/+page.svelte': 'Community',
	'./players/+page.svelte': 'Players',
	'./players/[code]/+page.svelte': 'Player',
	'./players/[code]/compare/+page.svelte': 'Player',
	'./players/[code]/insights/+page.svelte': 'Player',
	'./players/[code]/insights/history/+page.svelte': 'Player',
	'./players/[code]/insights/partners/+page.svelte': 'Player',
	'./players/[code]/insights/chance/+page.svelte': 'Check your chance',
	'./players/[code]/insights/chance/teams/+page.svelte': 'Find even teams',
	'./players/[code]/insights/recap/+page.svelte': 'Season recap',
	'./players/[code]/insights/recap/month/+page.svelte': 'Month recap',
	'./players/[code]/insights/recap/events/[event]/+page.svelte': 'Event recap',
	'./organizer/+page.svelte': 'Organize',
	'./organizer/new/+page.svelte': 'Become an organizer',
	'./clubs/new/+page.svelte': 'Create a club',
	'./clubs/[code]/+page.svelte': 'Club',
	'./clubs/[code]/manage/+page.svelte': 'Club',
	'./clubs/invites/[key]/+page.svelte': 'Club invite',
	'./clubs/[code]/admins/+page.svelte': 'Admins',
	'./clubs/[code]/organizers/+page.svelte': 'Organizers',
	'./organizer/events/[code]/+page.svelte': 'Event',
	'./organizer/events/[code]/matches/[match]/+page.svelte': 'Match',
	'./organizer/events/[code]/matches/[match]/correct/+page.svelte': 'Correct this match',
	'./organizer/events/[code]/matches/new/+page.svelte': 'Add a match',
	'./organizer/events/[code]/uploads/[file]/+page.svelte': 'Upload',
	'./organizer/results-files/[code]/+page.svelte': 'Results file',
	'./organizer/verification/[code]/+page.svelte': 'Apply for verification',
	'./organizer/platforms/[code]/+page.svelte': 'Platforms',
	'./organizer/members/[code]/+page.svelte': 'Members',
	'./organizer/invites/[key]/+page.svelte': 'Organizer invite',
	'./link/consent/+page.svelte': 'Link your account',
	'./link/continue/+page.svelte': 'Continue linking your account',
	'./account/login/+page.svelte': 'Sign in',
	'./account/signup/+page.svelte': 'Create account',
	'./account/provider/callback/+page.svelte': 'Sign in',
	'./account/sign-out/+page.svelte': 'Sign out',
	'./account/verify-email/[key]/+page.svelte': 'Verify your email',
	'./account/password/reset/+page.svelte': 'Reset your password',
	'./account/password/reset/key/[key]/+page.svelte': 'Choose a new password',
	'./account/export/[key]/+page.svelte': 'Download your data',
	'./account/sessions/+page@.svelte': 'Signed-in devices'
};

// Real props for each page, as SvelteKit passes them. The match pages need their load data.
const MATCH_CODE = buildCode('match', '7QK2H9WD3NF');
const PLAYER_CODE = buildCode('player', '9HJD3XK');
const propsFor = (path: string): Record<string, unknown> => {
	if (
		path.startsWith('./players/[code]/insights/') ||
		path === './players/[code]/compare/+page.svelte'
	) {
		return { params: { code: PLAYER_CODE }, data: { format: null } };
	}
	if (path === './insights/community/+page.svelte') return { data: { format: null } };
	if (path === './players/+page.svelte') {
		return { data: { view: 'search', format: 'doubles', area: 'everywhere' } };
	}
	if (path === './matches/+page.svelte' || path === './organizer/+page.svelte') {
		return { data: { page: 1 } };
	}
	if (path === './players/[code]/matches/+page.svelte') {
		return {
			params: { code: PLAYER_CODE },
			data: { page: 1, states: [], format: null, preview: false }
		};
	}
	if (
		path === './matches/[code]/+page.svelte' ||
		path === './matches/[code]/correct/+page.svelte' ||
		path === './matches/[code]/settle/+page.svelte'
	) {
		return { params: { code: MATCH_CODE } };
	}
	if (path === './link/consent/+page.svelte') return { data: { request: null } };
	if (path === './link/continue/+page.svelte') return { data: { authorize: null } };
	if (path === './organizer/events/[code]/+page.svelte') return { params: { code: 'E-SEED-0002' } };
	if (path === './organizer/events/[code]/matches/[match]/+page.svelte') {
		return { params: { code: 'E-SEED-0002', match: MATCH_CODE } };
	}
	if (path === './organizer/events/[code]/matches/[match]/correct/+page.svelte') {
		return { params: { code: 'E-SEED-0002', match: MATCH_CODE } };
	}
	if (path === './organizer/events/[code]/matches/new/+page.svelte') {
		return { params: { code: 'E-SEED-0002' } };
	}
	if (path === './organizer/events/[code]/uploads/[file]/+page.svelte') {
		return { params: { code: 'E-SEED-0002', file: 'F-MOCK-0001' } };
	}
	if (path === './organizer/platforms/[code]/+page.svelte') {
		return { params: { code: 'G-K7MQ-2RD4' } };
	}
	if (path === './organizer/members/[code]/+page.svelte') {
		return { params: { code: 'G-K7MQ-2RD4' } };
	}
	if (path === './organizer/verification/[code]/+page.svelte') {
		return { params: { code: 'G-WN3P-8TQX' } };
	}
	if (path.startsWith('./clubs/[code]/')) return { params: { code: 'C-TEST-0001' } };
	if (path === './players/[code]/+page.svelte') return { params: { code: PLAYER_CODE } };
	if (path === './organizer/results-files/[code]/+page.svelte') {
		return { params: { code: 'F-MOCK-0001' } };
	}
	return { params: { key: 'example-key' } };
};

describe('route pages', () => {
	it('covers every route the shell links to', () => {
		expect(Object.keys(pages).sort()).toEqual([...Object.keys(expected), './+page.svelte'].sort());
	});

	it('has a page for every path in ROUTES', () => {
		// `account` is a layout, not a page, so it has no +page.svelte of its own. `dataExport` is
		// the guarded base of the emailed link `/account/export/[key]`, which has a key.
		// `profile` and `ratings` are redirects to Home, and `rankings` one to the Rankings view of
		// Players, so they have a +page.ts and no page.
		const { account, dataExport, profile, ratings, rankings, ...pagePaths } = ROUTES;
		expect(account).toBe('/account');
		expect(dataExport).toBe('/account/export');
		expect([profile, ratings, rankings]).toEqual(['/profile', '/ratings', '/rankings']);
		for (const path of Object.values(pagePaths)) {
			const file = path === '/' ? './+page.svelte' : `.${path}/+page.svelte`;
			const reset = `.${path}/+page@.svelte`;
			expect(
				Object.keys(pages).some((page) => page === file || page === reset),
				path
			).toBe(true);
		}
	});

	for (const [path, heading] of Object.entries(expected)) {
		it(`${path} has one h1 and a title`, () => {
			const { body, head } = render(pages[path].default, { props: propsFor(path) });
			expect(body.match(/<h1[\s>]/g)).toHaveLength(1);
			// A heading from a component (CardTitle) carries Svelte's empty comment markers.
			const text = body.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1].replace(/<!--[^>]*-->/g, '');
			expect(text).toBe(heading);
			expect(head).toMatch(/<title>[^<]*OPEN Pickleball<\/title>/);
		});
	}

	it('has no h1 on Home until the player is found, because the name is the h1', () => {
		// Home is the player's own profile: its h1 is the player's name, which the server render
		// can't know. The e2e tests check the h1 once the profile has loaded.
		const home = render(pages['./+page.svelte'].default);
		expect(home.body).not.toMatch(/<h1[\s>]/);
		expect(home.head).toContain('<title>OPEN Pickleball</title>');
	});

	it('titles /matches while it opens the list, and has no code in the match title', () => {
		const history = render(pages['./matches/+page.svelte'].default, {
			props: propsFor('./matches/+page.svelte')
		});
		expect(history.head).toContain('<title>Matches · OPEN Pickleball</title>');
		const detail = render(pages['./matches/[code]/+page.svelte'].default, {
			props: propsFor('./matches/[code]/+page.svelte')
		});
		// The match isn't loaded yet. Once it is, the title is its format and date.
		expect(detail.head).toContain('<title>Match · OPEN Pickleball</title>');
		expect(detail.head).not.toContain(MATCH_CODE);
	});

	it('titles a player profile "Player" until the player is loaded', () => {
		const profile = render(pages['./players/[code]/+page.svelte'].default, {
			props: propsFor('./players/[code]/+page.svelte')
		});
		expect(profile.head).toContain('<title>Player · OPEN Pickleball</title>');
		expect(ROUTES.player).toBe('/players/[code]');
	});

	it('titles the Players page', () => {
		const players = render(pages['./players/+page.svelte'].default, {
			props: propsFor('./players/+page.svelte')
		});
		expect(players.head).toContain('<title>Players · OPEN Pickleball</title>');
		expect(ROUTES.players).toBe('/players');
	});

	it('titles the Profile details page', () => {
		const details = render(pages['./profile/details/+page.svelte'].default);
		expect(details.head).toContain('<title>Profile details · OPEN Pickleball</title>');
	});

	it('titles the organizer upload pages before their Event or file is read', () => {
		const event = render(pages['./organizer/events/[code]/+page.svelte'].default, {
			props: propsFor('./organizer/events/[code]/+page.svelte')
		});
		expect(event.head).toContain('<title>Event · OPEN Pickleball</title>');
		const report = render(pages['./organizer/results-files/[code]/+page.svelte'].default, {
			props: propsFor('./organizer/results-files/[code]/+page.svelte')
		});
		expect(report.head).toContain('<title>Results file · OPEN Pickleball</title>');
	});

	/** What an old address's load throws: a redirect, as SvelteKit sees it. */
	function redirectOf(run: () => unknown): unknown {
		try {
			run();
		} catch (error) {
			return isRedirect(error) ? error : undefined;
		}
		return undefined;
	}
	const url = (path: string) => ({ url: new URL(`http://localhost${path}`) }) as never;

	it('sends /profile and /profile/ratings to Home', () => {
		for (const load of [oldProfile, oldProfileRatings]) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the load needs no event
			expect(redirectOf(() => load({} as any))).toMatchObject({ status: 308, location: '/' });
		}
	});

	it('sends /ratings to Home, keeping the format picked', () => {
		expect(redirectOf(() => oldRatings(url('/ratings')))).toMatchObject({
			status: 308,
			location: '/'
		});
		expect(redirectOf(() => oldRatings(url('/ratings?format=singles')))).toMatchObject({
			status: 308,
			location: '/?format=singles'
		});
	});

	it('keeps copy plain: no em dashes in any page', () => {
		for (const [path, page] of Object.entries(pages)) {
			const { body, head } = render(page.default, { props: propsFor(path) });
			expect(body + head, path).not.toContain('\u2014');
		}
	});
});

describe('app.html', () => {
	it('has theme-color metas for both color schemes', () => {
		expect(appHtml).toContain(
			'<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)" />'
		);
		expect(appHtml).toContain(
			'<meta name="theme-color" content="#f7f3e8" media="(prefers-color-scheme: light)" />'
		);
	});

	it('keeps the body classes from the theme work', () => {
		expect(appHtml).toContain('class="bg-primary font-body text-secondary antialiased"');
	});

	// The content security policy (src/csp.ts) hashes only SvelteKit's own inline script, so
	// app.html must not add one.
	it('has no inline script', () => {
		expect(appHtml).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
	});

	// After %sveltekit.head%, which holds the CSP meta tag, so the policy covers it. Still a
	// blocking script in the head, so it runs before first paint.
	it('loads the theme script as a blocking file in the head, after the SvelteKit head', () => {
		const tag = '<script src="/theme.js"></script>';
		expect(appHtml).toContain(tag);
		expect(appHtml.indexOf(tag)).toBeGreaterThan(appHtml.indexOf('%sveltekit.head%'));
		expect(appHtml.indexOf(tag)).toBeLessThan(appHtml.indexOf('</head>'));
	});

	describe('no-flash theme script (static/theme.js)', () => {
		// Runs the script against stand-ins for the document and localStorage.
		function run(stored: string | null | 'throws') {
			const script = themeScript;
			const metas = [{ content: '#000000' }, { content: '#f7f3e8' }];
			const documentElement = { dataset: {} as { theme?: string } };
			const document = { documentElement, querySelectorAll: () => metas };
			const localStorage = {
				getItem: () => {
					if (stored === 'throws') throw new Error('blocked');
					return stored;
				}
			};
			new Function('document', 'localStorage', script)(document, localStorage);
			return { theme: documentElement.dataset.theme, metas: metas.map((m) => m.content) };
		}

		it('applies a stored light choice to <html> and the metas', () => {
			expect(run('light')).toEqual({ theme: 'light', metas: ['#f7f3e8', '#f7f3e8'] });
		});

		it('applies a stored dark choice to <html> and the metas', () => {
			expect(run('dark')).toEqual({ theme: 'dark', metas: ['#000000', '#000000'] });
		});

		it('leaves the system setting in charge when nothing valid is stored', () => {
			for (const stored of [null, 'sepia']) {
				expect(run(stored)).toEqual({ theme: undefined, metas: ['#000000', '#f7f3e8'] });
			}
		});

		it('survives blocked storage', () => {
			expect(run('throws').theme).toBeUndefined();
		});
	});
});
