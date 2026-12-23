import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError, type Api } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { forgetPlayerName, hintPlayerName, playerNameHint } from './name-hint.js';
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { RATING_TERMS } from './ratings.js';
import { fetchPlayerProfile } from './services.js';
import type { PlayerProfile as Profile, PlayerRatings, Rating } from './types.js';

const CODE = 'P-9HJD-3XKB';

// Made-up players and numbers.
function profile(more: Partial<Profile> = {}): Profile {
	return {
		code: CODE,
		displayName: 'Oren Quill',
		city: 'Zorvale',
		region: 'Quenmarch',
		genderDivision: null,
		age: null,
		picture: null,
		...more
	};
}

function rating(more: Partial<Rating> = {}): Rating {
	return {
		format: 'doubles',
		value: 3.84,
		reliability: 91,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 48,
		lastPlayed: '2026-11-17',
		percentile: null,
		...more
	};
}

const RATINGS: PlayerRatings = { demonstration: true, ratings: [rating()] };
const failure = () =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'server_error',
		message: 'Server error.',
		fields: {}
	});

function deps(more: Partial<PlayerProfileDeps> = {}): PlayerProfileDeps {
	return {
		fetchProfile: async () => profile(),
		fetchRatings: async () => RATINGS,
		// No engine version, so no read leaves the test and the popover has no link.
		engineVersion: async () => null,
		...more
	};
}

const never = <T>() => new Promise<T>(() => {});

// A loaded profile keeps its name for its code, so each test starts without one.
afterEach(() => forgetPlayerName(CODE));

describe('PlayerProfile', () => {
	it('shows the name as the title, the initials, the code and where they play', async () => {
		const screen = await render(PlayerProfile, { code: CODE.toLowerCase(), deps: deps() });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		await expect.element(screen.getByText(CODE)).toBeVisible();
		await expect.element(screen.getByText('Zorvale, Quenmarch')).toBeVisible();
		const avatar = screen.container.querySelector('[data-slot="avatar"]') as HTMLElement;
		expect(avatar.textContent?.trim()).toBe('OQ');
		expect(avatar.getAttribute('aria-hidden')).toBe('true');
		expect(document.title).toBe('Oren Quill · OPEN Pickleball');
	});

	it('shows the picture the API sent in the header, as the small size', async () => {
		const picture = { small: '/made-up/oren-128.png', large: '/made-up/oren-512.png' };
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => profile({ picture }) })
		});
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		const image = screen.container.querySelector('[data-slot="avatar"] img');
		expect(image?.getAttribute('src')).toBe(picture.small);
		expect(image?.getAttribute('alt')).toBe('');
	});

	it('shows the code the backend sent, not the one in the address', async () => {
		const screen = await render(PlayerProfile, { code: 'p9hjd3xkb', deps: deps() });
		await expect.element(screen.getByText(CODE)).toBeVisible();
		expect(screen.container.textContent).not.toContain('p9hjd3xkb');
	});

	it.each([
		['Tamsin V.', 'TV'],
		['Bea', 'B'],
		['kit  ashdown  jones', 'KA']
	])('takes the initials of %s as %s', async (displayName, initials) => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => profile({ displayName }) })
		});
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		const avatar = screen.container.querySelector('[data-slot="avatar"]') as HTMLElement;
		expect(avatar.textContent?.trim()).toBe(initials);
	});

	it.each([
		['both', 'Zorvale', 'Quenmarch', 'Zorvale, Quenmarch'],
		['only the city', 'Zorvale', null, 'Zorvale'],
		['only the region', null, 'Quenmarch', 'Quenmarch']
	])('shows %s of where they play', async (_, city, region, line) => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => profile({ city, region }) })
		});
		await expect.element(screen.getByTestId('player-place')).toHaveTextContent(line);
		expect(screen.container.textContent).not.toMatch(/hidden|private|null/i);
	});

	it('shows no place line at all when the city and region are both null', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => profile({ city: null, region: null }) })
		});
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		await expect.element(screen.getByTestId('player-place')).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/hidden|private|null/i);
	});

	it.each([
		['both', 'mens', 42, 'Man · Age 42'],
		['the gender alone', 'womens', null, 'Woman'],
		['the age alone', null, 18, 'Age 18']
	])(
		'shows %s under the name when the backend sends it',
		async (_name, genderDivision, age, text) => {
			const screen = await render(PlayerProfile, {
				code: CODE,
				deps: deps({ fetchProfile: async () => profile({ genderDivision, age }) })
			});
			await expect.element(screen.getByTestId('player-division-age')).toHaveTextContent(text);
			expect(screen.container.textContent).not.toMatch(/hidden|private|null/i);
		}
	);

	it('shows the gender and no band from a backend that sends an age group and no age', async () => {
		// As backend v0.1.3 and older answer `get_player`, through the app's own reading of it.
		const older = {
			code: CODE,
			display_name: 'Oren Quill',
			city: null,
			region: null,
			home_club: null,
			gender_division: 'mens',
			age_group: '35+',
			picture: null
		};
		const GET = async () => ({ data: older, response: new Response() });
		const api = { open: { GET } } as unknown as Api;
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: (code) => fetchPlayerProfile(code, { api }) })
		});
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		expect(screen.getByTestId('player-division-age').element().textContent).toBe('Man');
		expect(screen.container.textContent).not.toMatch(/35\+|age group|undefined|null/i);
	});

	it('shows no gender or age line when both are null', async () => {
		const screen = await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		await expect.element(screen.getByTestId('player-division-age')).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/hidden|private|null/i);
	});

	it('shows the current ratings with reliability and the Demonstration badge', async () => {
		const screen = await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Current ratings' }))
			.toBeVisible();
		// One tile: the made-up player has a Doubles rating and no Singles one.
		const tiles = screen.getByTestId('ratings').getByRole('listitem');
		expect(tiles.elements()).toHaveLength(1);
		await expect.element(screen.getByText('No Singles rating yet')).not.toBeInTheDocument();
		const tile = tiles.first();
		await expect.element(tile).toBeVisible();
		expect(tile.element().textContent).toContain('3.84');
		await expect.element(tile.getByRole('img', { name: 'Reliability: Reliable' })).toBeVisible();
		// One label for the section, by its title, not one per tile.
		expect(tile.element().textContent).not.toContain('Demonstration');
		await expect
			.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
		expect(screen.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
		expect(screen.container.textContent).not.toMatch(/OPEN rating/i);
	});

	it('reaches the ratings info button by Tab and opens it with Enter', async () => {
		const screen = await render(PlayerProfile, { code: CODE, deps: deps() });
		const info = screen.getByRole('button', { name: 'About these ratings' });
		await expect.element(info).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		expect(document.activeElement).toBe(info.element());
		await userEvent.keyboard('{Enter}');
		await expect.element(info).toHaveAttribute('aria-expanded', 'true');
		await expect.element(page.getByRole('dialog', { name: 'About these ratings' })).toBeVisible();
		await expect.element(page.getByText(RATING_TERMS.reliability.text)).toBeVisible();
	});

	it('links the ratings popover to how reliability is calculated, at the version it reads', async () => {
		let reads = 0;
		const engineVersion = async () => {
			reads += 1;
			return '1.0.0';
		};
		const screen = await render(PlayerProfile, { code: CODE, deps: deps({ engineVersion }) });
		await screen.getByRole('button', { name: 'About these ratings' }).click();
		const link = page
			.getByRole('dialog', { name: 'About these ratings' })
			.getByRole('link', { name: 'See exactly how it is calculated (opens in a new tab)' });
		await expect
			.element(link)
			.toHaveAttribute(
				'href',
				'https://github.com/openpickleball/engine/blob/v1.0.0/docs/model.md#reliability'
			);
		expect(reads).toBe(1);
	});

	it('shows no ratings section when the ratings are a 404', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchRatings: async () => null })
		});
		await expect.element(screen.getByRole('heading', { level: 1 })).toBeVisible();
		await expect.element(screen.getByRole('heading', { level: 2 })).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/ratings to show|rating yet/i);
	});

	it('says the player has no rating yet when the list is empty', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchRatings: async () => ({ demonstration: true, ratings: [] }) })
		});
		await expect
			.element(
				screen.getByText(
					"Oren Quill doesn't have a rating yet. Ratings come from matches that count."
				)
			)
			.toBeVisible();
	});

	it('keeps the profile when only the ratings fail', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchRatings: async () => Promise.reject(failure()) })
		});
		await expect.element(screen.getByText(/We can't load these ratings right now/)).toBeVisible();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
	});

	it('shows a loading line under a plain title while the profile loads', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: () => never(), fetchRatings: () => never() })
		});
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeVisible();
		expect(document.title).toBe('Player · OPEN Pickleball');
	});

	it('shows an error with Try again that works from the keyboard', async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(profile());
		const fetchRatings = vi.fn<PlayerProfileDeps['fetchRatings']>(async () => RATINGS);
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: { fetchProfile, fetchRatings, engineVersion: async () => null }
		});

		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		const retry = screen.getByRole('button', { name: 'Try again' });
		await expect.element(retry).toBeVisible();
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		expect(document.activeElement).toBe(retry.element());
		await userEvent.keyboard('{Enter}');

		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		expect(fetchProfile).toHaveBeenCalledTimes(2);
		expect(fetchRatings).toHaveBeenCalledTimes(2);
	});

	it('shows the not-found page when the profile is a 404', async () => {
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => null, fetchRatings: async () => null })
		});
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toBeVisible();
		await expect.element(screen.getByRole('link', { name: 'Back to home' })).toBeVisible();
		expect(document.title).toBe("We couldn't find this page · OPEN Pickleball");
	});

	it('fits a long name in a 320px column without scrolling sideways', async () => {
		await page.viewport(320, 800);
		const name = `${'W'.repeat(120)} Quill`;
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({
				fetchProfile: async () =>
					profile({ displayName: name, city: 'X'.repeat(120), region: 'Quenmarch' })
			})
		});
		await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent(name);
		await expect.element(screen.getByTestId('ratings')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});

	it('fits a long name with no rating yet in a 320px column', async () => {
		await page.viewport(320, 800);
		const name = 'W'.repeat(120);
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({
				fetchProfile: async () => profile({ displayName: name }),
				fetchRatings: async () => ({ demonstration: true, ratings: [] })
			})
		});
		await expect.element(screen.getByText(/doesn't have a rating yet/)).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		expect((screen.container as HTMLElement).scrollWidth).toBeLessThanOrEqual(320);
	});

	it('waits for a section, then shows what it renders below the ratings', async () => {
		let release!: () => void;
		const section = {
			load: vi.fn(() => new Promise<void>((resolve) => (release = resolve))),
			cancel: vi.fn()
		};
		const children = createRawSnippet((profile: () => Profile) => ({
			render: () => `<p data-testid="below">Below ${profile().displayName}</p>`
		}));
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps(),
			section,
			children
		});
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		expect(section.load).toHaveBeenCalledWith(CODE);
		release();
		await expect.element(screen.getByTestId('below')).toHaveTextContent('Below Oren Quill');
		const ratings = screen.getByTestId('ratings').element();
		const below = screen.getByTestId('below').element();
		expect(ratings.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		await screen.unmount();
		expect(section.cancel).toHaveBeenCalled();
	});
});

// The title is what SvelteKit announces as a page opens (frontend#869).
describe('PlayerProfile announcing the name', () => {
	afterEach(() => {
		forgetPlayerName('P-4RWN-8TQ3');
		document.getElementById('svelte-announcer')?.remove();
		session.reset();
	});

	const announced = () =>
		document.querySelector('[data-testid="name-announcer"]')?.textContent?.trim();
	const loading = { fetchProfile: () => never<Profile>(), fetchRatings: () => never<null>() };
	/** SvelteKit's announcer as it stands after a navigation that opened the page. */
	function heard(text: string) {
		const region = document.createElement('div');
		region.id = 'svelte-announcer';
		region.textContent = text;
		document.body.append(region);
	}

	it('uses the name a list had as the title while the profile loads, and only the title', async () => {
		hintPlayerName(CODE, 'Oren Quill');
		const screen = await render(PlayerProfile, { code: CODE, deps: deps(loading) });
		await expect.poll(() => document.title).toBe('Oren Quill · OPEN Pickleball');
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeVisible();
		expect(announced()).toBe('');
	});

	it('puts that name in a detail page title too', async () => {
		hintPlayerName(CODE, 'Oren Quill');
		await render(PlayerProfile, {
			code: CODE,
			detail: PlayerDetail,
			pageName: 'Compare',
			deps: deps(loading)
		});
		await expect.poll(() => document.title).toBe('Compare · Oren Quill · OPEN Pickleball');
	});

	it("never uses another player's name", async () => {
		hintPlayerName('P-4RWN-8TQ3', 'Tamsin Vale');
		await render(PlayerProfile, { code: CODE, deps: deps(loading) });
		await expect.poll(() => document.title).toBe('Player · OPEN Pickleball');
	});

	it('drops the name after a sign out and for another account', async () => {
		session.apply({ status: 'signed_in', email: 'player@example.com' });
		hintPlayerName(CODE, 'Oren Quill');
		session.apply({ status: 'signed_in', email: 'other@example.com' });
		expect(playerNameHint(CODE)).toBeNull();

		hintPlayerName(CODE, 'Oren Quill');
		session.beginSignOut();
		session.endSignOut();
		expect(playerNameHint(CODE)).toBeNull();
	});

	it('says the title once the name is in, when nothing said it', async () => {
		heard('Player · OPEN Pickleball');
		await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect.poll(announced).toBe('Oren Quill · OPEN Pickleball');
		const region = document.querySelector('[data-testid="name-announcer"]');
		expect(region?.getAttribute('aria-live')).toBe('polite');
	});

	it('says nothing when the page opened with that title', async () => {
		hintPlayerName(CODE, 'Oren Quill');
		heard('Oren Quill · OPEN Pickleball');
		const screen = await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect.element(screen.getByText(CODE)).toBeVisible();
		expect(announced()).toBe('');
	});

	it("says the backend's name when the list had an old one", async () => {
		hintPlayerName(CODE, 'Oren Q.');
		heard('Oren Q. · OPEN Pickleball');
		await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect.poll(announced).toBe('Oren Quill · OPEN Pickleball');
		expect(document.title).toBe('Oren Quill · OPEN Pickleball');
		expect(playerNameHint(CODE)).toBe('Oren Quill');
	});

	it('drops the name on a 404', async () => {
		hintPlayerName(CODE, 'Oren Quill');
		await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: async () => null, fetchRatings: async () => null })
		});
		await expect.poll(() => document.title).toBe("We couldn't find this page · OPEN Pickleball");
		expect(playerNameHint(CODE)).toBeNull();
		expect(announced()).toBe('');
	});

	it('goes back to the plain title when the profile fails', async () => {
		hintPlayerName(CODE, 'Oren Quill');
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: deps({ fetchProfile: () => Promise.reject(failure()) })
		});
		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		expect(document.title).toBe('Player · OPEN Pickleball');
		expect(announced()).toBe('');
	});

	it('leaves the name to the focused title after Try again', async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(failure())
			.mockResolvedValue(profile());
		const screen = await render(PlayerProfile, { code: CODE, deps: deps({ fetchProfile }) });
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toHaveFocus();
		expect(announced()).toBe('');
	});

	it('says nothing on your own page', async () => {
		const screen = await render(PlayerProfile, { code: CODE, own: true, deps: deps() });
		await expect.element(screen.getByText(CODE)).toBeVisible();
		expect(announced()).toBe('');
	});
});
