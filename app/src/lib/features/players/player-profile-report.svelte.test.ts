import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { MADE_UP_PICTURE } from '#lib/mocks/test-pictures.js';
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import * as services from './services.js';
import type { PlayerProfile as Profile } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// The dialog has its own tests. Here nothing is sent.
vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	reportPicture: vi.fn()
}));

// Made-up players. The picture is a generated shape, served with no request.
const CODE = 'P-9HJD-3XKB';
const VIEWER = 'P-4RWN-8TQ3';
const PICTURE = { small: MADE_UP_PICTURE, large: MADE_UP_PICTURE };

function profile(more: Partial<Profile> = {}): Profile {
	return {
		code: CODE,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: null,
		age: null,
		picture: PICTURE,
		...more
	};
}

const deps = (more: Partial<Profile> = {}): PlayerProfileDeps => ({
	fetchProfile: async () => profile(more),
	engineVersion: noVersion,
	fetchRatings: async () => ({ demonstration: true, ratings: [] })
});

const title = () => page.getByRole('heading', { level: 1, name: 'Oren Quill' });
const reportButton = () => page.getByRole('button', { name: 'Report picture' });

describe('PlayerProfile, Report picture', () => {
	it("shows on another player's profile with a picture", async () => {
		await render(PlayerProfile, { code: CODE, deps: deps(), viewer: VIEWER });
		await expect.element(title()).toBeVisible();
		await expect.element(reportButton()).toBeVisible();
		expect(vi.mocked(services.reportPicture)).not.toHaveBeenCalled();
	});

	it('is not there without a picture', async () => {
		await render(PlayerProfile, { code: CODE, deps: deps({ picture: null }), viewer: VIEWER });
		await expect.element(title()).toBeVisible();
		await expect.element(reportButton()).not.toBeInTheDocument();
	});

	it('is not there on your own profile', async () => {
		await render(PlayerProfile, { code: CODE.toLowerCase(), deps: deps(), viewer: CODE });
		await expect.element(title()).toBeVisible();
		await expect.element(reportButton()).not.toBeInTheDocument();
	});

	it('is not there on Home or before the page knows who is looking (no viewer)', async () => {
		await render(PlayerProfile, { code: CODE, deps: deps() });
		await expect.element(title()).toBeVisible();
		await expect.element(reportButton()).not.toBeInTheDocument();
	});

	it('is not there on the Insights pages', async () => {
		await render(PlayerProfile, { code: CODE, deps: deps(), viewer: VIEWER, detail: PlayerDetail });
		await expect.element(title()).toBeVisible();
		await expect.element(reportButton()).not.toBeInTheDocument();
	});
});
