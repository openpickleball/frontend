/**
 * Simple Home keeps its own scroll position, apart from the standard Home's (frontend#759). Its
 * ratings and the waiting notice arrive after the first paint and move the page, so the browser's
 * restore lands in the wrong place: Home scrolls back once Simple Home has its full height. An
 * entry the standard Home left opens Simple Home at the top. Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import type { PlayerCode } from '#lib/domain/index.js';
import { needsYou } from '#lib/features/matches/index.js';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
const ratings = vi.hoisted(() => ({ settle: (() => {}) as (value: unknown) => void }));
vi.mock('#lib/features/players/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	fetchRatings: vi.fn(
		() =>
			new Promise((resolve) => {
				ratings.settle = resolve;
			})
	)
}));
const clubs = vi.hoisted(() => ({ settle: (() => {}) as (value: unknown) => void }));
vi.mock('#lib/features/clubs/memberships.js', () => ({
	myMemberships: () =>
		new Promise((resolve) => {
			clubs.settle = resolve;
		})
}));

const { default: Home } = await import('./+page.svelte');

type Options = { id: string; capture: () => unknown; restore: (value: unknown) => void };
const registration = (id: string) =>
	vi
		.mocked(snapshot)
		.mock.calls.map(([options]) => options as unknown as Options)
		.findLast((options) => options.id === id);
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

let scrollTo: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
	needsYou.status = 'ready';
});

afterEach(async () => {
	// Unmount first: a mounted gate reads the code again when the store resets.
	await cleanup();
	simpleView.chosen = false;
	myCode.reset();
	needsYou.reset();
	vi.mocked(snapshot).mockClear();
	vi.restoreAllMocks();
});

async function openSimple(kept: unknown) {
	simpleView.chosen = true;
	await render(Home);
	await expect.element(page.getByText('Loading your ratings…', { exact: true })).toBeVisible();
	const own = registration('simple-home');
	expect(own).toBeDefined();
	own?.restore(kept);
	flushSync();
	await frame();
	// Not before Simple Home has its full height.
	expect(scrollTo).not.toHaveBeenCalled();
	ratings.settle({ demonstration: true, ratings: [] });
	await frame();
	expect(scrollTo).not.toHaveBeenCalled();
	clubs.settle([]);
	await expect.element(page.getByText(/You don't have a rating yet/)).toBeVisible();
	await frame();
}

describe("Simple Home's own scroll position", () => {
	it('captures it only on Simple Home', async () => {
		simpleView.chosen = true;
		await render(Home);
		expect(registration('simple-home')?.capture()).toBe(window.scrollY);
	});

	it('scrolls back to it once the ratings and the clubs have come', async () => {
		await openSimple(900);
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 900, behavior: 'instant' });
	});

	it('opens at the top for an entry the standard Home left', async () => {
		await openSimple(null);
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'instant' });
	});

	it('never moves the standard Home', async () => {
		myCode.status = 'error';
		await render(Home);
		await expect.element(page.getByText(/load your profile/)).toBeVisible();
		const own = registration('simple-home');
		expect(own?.capture()).toBeNull();
		own?.restore(900);
		flushSync();
		await frame();
		expect(scrollTo).not.toHaveBeenCalled();
	});
});
