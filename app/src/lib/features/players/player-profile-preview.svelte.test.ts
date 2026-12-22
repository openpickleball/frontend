import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, AGREEMENTS_REQUIRED_MESSAGE } from '#lib/api/index.js';
import { agreements } from '#lib/features/auth/index.js';
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfile as Profile, PlayerRatings } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// The preview of your own profile (frontend#467): what the page waits for, what it never shows, and
// the note that stays. A made-up player.

const CODE = 'P-4RWN-8TQ3';
const RATINGS: PlayerRatings = { demonstration: true, ratings: [] };
const person = (displayName: string): Profile => ({
	code: CODE,
	displayName,
	city: null,
	region: null,
	genderDivision: null,
	age: null,
	picture: null
});
const failure = (code = 'server_error') =>
	new AppError({ kind: 'server', status: 500, code, message: '', fields: {} });

type Held = 'loading' | 'ready' | 'failed';
const owner = (held: Held, preview = false, more: object = {}) => ({
	held,
	preview,
	viewAs: preview ? ('signed_in' as const) : undefined,
	errorCode: null,
	errorKind: null,
	yours: false,
	retry: async () => {},
	...more
});

const note = '[data-testid="own-profile-note"]';

describe('PlayerProfile with an owner', () => {
	it('reads nothing while it waits to know whose page it is, then reads once', async () => {
		const fetchProfile = vi.fn(async () => person('Tamsin Vale'));
		const fetchRatings = vi.fn(async () => RATINGS);
		const section = { load: vi.fn(async () => true), cancel: vi.fn() };
		const props = {
			code: CODE,
			deps: { fetchProfile, fetchRatings, engineVersion: noVersion },
			section
		};
		const screen = await render(PlayerProfile, { ...props, owner: owner('loading') });
		await expect.element(screen.getByRole('status')).toHaveTextContent('Loading this player…');
		expect(fetchProfile).not.toHaveBeenCalled();
		expect(fetchRatings).not.toHaveBeenCalled();
		expect(section.load).not.toHaveBeenCalled();
		expect(screen.container.querySelector(note)).toBeNull();

		await screen.rerender({ owner: owner('ready', true) });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Tamsin Vale' }))
			.toBeVisible();
		expect(fetchProfile).toHaveBeenCalledTimes(1);
		expect(section.load).toHaveBeenCalledTimes(1);
		expect(screen.container.querySelector(note)).not.toBeNull();
	});

	it('never shows one view under the other, going either way', async () => {
		const pending: ((value: Profile) => void)[] = [];
		const fetchProfile = () => new Promise<Profile>((resolve) => pending.push(resolve));
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: { fetchProfile, engineVersion: noVersion, fetchRatings: async () => RATINGS },
			owner: owner('ready')
		});
		// Every state the page is ever in, not only the one it settles in.
		const bad: string[] = [];
		const watch = new MutationObserver(() => {
			const shown = screen.container.querySelector('h1')?.textContent ?? '';
			const marked = screen.container.querySelector(note) !== null;
			if (shown === (marked ? 'Own view' : 'Others see')) bad.push(shown);
		});
		watch.observe(screen.container, { childList: true, subtree: true, characterData: true });

		pending[0](person('Own view'));
		await expect.element(screen.getByRole('heading', { name: 'Own view' })).toBeVisible();
		await screen.rerender({ owner: owner('ready', true) });
		expect(screen.container.textContent).not.toContain('Own view');
		pending[1](person('Others see'));
		await expect.element(screen.getByRole('heading', { name: 'Others see' })).toBeVisible();

		// Back to your own view, with the preview's slow answer still on its way.
		await screen.rerender({ owner: owner('ready') });
		expect(screen.container.textContent).not.toContain('Others see');
		await screen.rerender({ owner: owner('ready', true) });
		await screen.rerender({ owner: owner('ready') });
		pending[3](person('Others see'));
		pending[4](person('Own view'));
		await expect.element(screen.getByRole('heading', { name: 'Own view' })).toBeVisible();
		watch.disconnect();
		expect(bad).toEqual([]);
	});

	it('says the player did not load when nobody can say whose page it is, and asks again', async () => {
		const fetchProfile = vi.fn(async () => person('Tamsin Vale'));
		const retry = vi.fn(async () => {
			await screen.rerender({ owner: owner('ready', true, { retry }) });
		});
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: { fetchProfile, engineVersion: noVersion, fetchRatings: async () => RATINGS },
			owner: owner('failed', false, { retry })
		});
		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		expect(fetchProfile).not.toHaveBeenCalled();
		await screen.getByRole('button', { name: 'Try again' }).click();
		const title = screen.getByRole('heading', { level: 1, name: 'Tamsin Vale' });
		await expect.element(title).toBeVisible();
		await expect.element(title).toHaveFocus();
		expect(retry).toHaveBeenCalledTimes(1);
	});

	it('points to the agreements when they hold the question back', async () => {
		agreements.status = 'held';
		onTestFinished(() => agreements.reset());
		const screen = await render(PlayerProfile, {
			code: CODE,
			owner: owner('failed', false, { errorCode: 'agreements_required' })
		});
		await expect.element(screen.getByText(AGREEMENTS_REQUIRED_MESSAGE)).toBeVisible();
	});

	it('keeps the note while the preview loads, when it fails and on a 404', async () => {
		let settle: (value: Profile | null | Error) => void = () => {};
		const fetchProfile = () =>
			new Promise<Profile | null>((resolve, reject) => {
				settle = (value) => (value instanceof Error ? reject(value) : resolve(value));
			});
		const screen = await render(PlayerProfile, {
			code: CODE,
			deps: { fetchProfile, engineVersion: noVersion, fetchRatings: async () => RATINGS },
			owner: owner('ready', true)
		});
		const callout = screen.getByTestId('own-profile-note');
		await expect.element(callout).toBeVisible();
		settle(failure());
		await expect.element(screen.getByText("This player didn't load.")).toBeVisible();
		await expect.element(callout).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		settle(null);
		await expect
			.element(screen.getByRole('heading', { name: "We couldn't find this page" }))
			.toBeVisible();
		await expect.element(callout).toBeVisible();
	});

	it('says what others see of Compare on the profile, and not on the Insights pages', async () => {
		const deps = {
			fetchProfile: async () => person('Tamsin Vale'),
			engineVersion: noVersion,
			fetchRatings: async () => RATINGS
		};
		const screen = await render(PlayerProfile, { code: CODE, deps, owner: owner('ready', true) });
		const callout = screen.getByTestId('own-profile-note');
		const compare = callout.getByText(
			'Other players also see Compare with you, which shows them their own record against you.',
			{ exact: false }
		);
		const first = callout.getByText('This is your profile as other players see it.');
		await expect.element(first).toBeVisible();
		await expect.element(compare).toBeVisible();
		await screen.rerender({ detail: PlayerDetail });
		await expect.element(first).toBeVisible();
		await expect.element(compare).not.toBeInTheDocument();
	});
});
