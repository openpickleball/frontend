/**
 * Simple Home's waiting notice is read out when it appears (frontend#764): it can arrive after the
 * h1 took focus, so it shows inside a status region that is in the page from the start. Made-up
 * players, codes and ratings only.
 */
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the region's place needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import Fixture from './simple-home-live-fixture.test.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const SENTENCE = '1 match is waiting for you to check.';

beforeEach(() => {
	myCode.status = 'ready';
	myCode.code = 'P-TEST-0001' as PlayerCode;
	myCode.firstName = 'Wren';
	myCode.displayName = 'Wren Hollis';
});
afterEach(async () => {
	await cleanup();
	myCode.reset();
});

/** The status regions on the page that are not a loading spinner's. */
function regions(): Element[] {
	return [...document.querySelectorAll('[role="status"]')].filter(
		(region) => !region.closest('[aria-busy="true"]') && !region.hasAttribute('aria-busy')
	);
}

describe('Simple Home waiting notice for a screen reader', () => {
	it('is in an empty status region from the start, which takes the sentence when a match arrives', async () => {
		const control: { arrive?: () => void } = {};
		const ratings = new MyRatings(async () => ({ demonstration: true, ratings: [] }) as never);
		await render(Fixture, { control, ratings });
		const heading = page.getByRole('heading', { level: 1, name: 'Hello, Wren', exact: true });
		await expect.element(heading).toHaveFocus();
		await expect.element(page.getByRole('link', { name: 'Record a match' })).toBeVisible();

		const before = regions();
		expect(before).toHaveLength(1);
		const region = before[0];
		expect(region.textContent?.trim()).toBe('');

		control.arrive?.();
		await expect
			.element(page.getByRole('link', { name: 'Check the score', exact: true }))
			.toBeVisible();
		// The same region, not a new one, so a screen reader reads what was added to it.
		expect(regions()).toEqual([region]);
		expect(region.textContent).toContain(SENTENCE);
		expect(region.contains(page.getByText(SENTENCE, { exact: true }).element())).toBe(true);
		await expect.element(heading).toHaveFocus();
	});

	it('takes no room while it is empty', async () => {
		const ratings = new MyRatings(async () => ({ demonstration: true, ratings: [] }) as never);
		await render(Fixture, { control: {}, ratings });
		await expect.element(page.getByRole('link', { name: 'Record a match' })).toBeVisible();
		const [region] = regions();
		expect(region.getBoundingClientRect().height).toBe(0);
		expect(getComputedStyle(region).position).toBe('absolute');
	});
});
