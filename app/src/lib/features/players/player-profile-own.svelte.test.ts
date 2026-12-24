/** Your own page names itself, never "This player", and blames the right thing (frontend#867). */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';

const failure = (kind: AppErrorKind) =>
	new AppError({ kind, status: null, code: 'made_up', message: '', fields: {} });

const OWNER = {
	held: 'ready' as const,
	preview: false,
	yours: true,
	viewAs: undefined,
	errorCode: null,
	errorKind: null,
	retry: async () => {}
};

const props = (kind: AppErrorKind) => ({
	code: 'P-4RWN-8TQ3',
	deps: {
		fetchProfile: () => Promise.reject(failure(kind)),
		fetchRatings: async () => null,
		engineVersion: async () => null
	}
});

describe('PlayerProfile on your own page', () => {
	it.each([
		['Matches', "Your matches didn't load."],
		['Insights', "Your insights didn't load."],
		['Rating history', "Your rating history didn't load."],
		['Partners', "Your partners didn't load."],
		['Season recap', "Your season recap didn't load."],
		['Month recap', "Your month recap didn't load."],
		['Event recap', "Your event recap didn't load."]
	])('names %s when it fails', async (pageName, text) => {
		const screen = await render(PlayerProfile, {
			...props('server'),
			owner: OWNER,
			detail: PlayerDetail,
			pageName
		});
		await expect.element(screen.getByText(text)).toBeVisible();
		await expect.element(screen.getByRole('heading', { level: 1, name: pageName })).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/this player/i);
	});

	it.each([
		['server', 'Something went wrong on our side. Wait a moment, then try again.'],
		['network', 'Check your connection and try again.']
	] as const)('says what to do on Home after a %s failure', async (kind, text) => {
		const screen = await render(PlayerProfile, { ...props(kind), own: true });
		await expect.element(screen.getByText("Your profile didn't load.")).toBeVisible();
		await expect.element(screen.getByText(text, { exact: true })).toBeVisible();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
	});

	it("still says this player on another player's page", async () => {
		const screen = await render(PlayerProfile, {
			...props('server'),
			owner: { ...OWNER, yours: false },
			detail: PlayerDetail,
			pageName: 'Insights'
		});
		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		await expect.element(screen.getByRole('heading', { level: 1, name: 'Player' })).toBeVisible();
	});

	it('names the page while it loads', async () => {
		const screen = await render(PlayerProfile, {
			...props('server'),
			deps: { ...props('server').deps, fetchProfile: () => new Promise<never>(() => {}) },
			owner: OWNER,
			detail: PlayerDetail,
			pageName: 'Matches'
		});
		await expect.element(screen.getByRole('status')).toHaveTextContent('Loading your matches…');
	});
});
