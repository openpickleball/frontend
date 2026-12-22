import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from '#lib/features/players/index.js';
import CommunityPage from './community-page.svelte';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const trail = () => page.getByRole('navigation', { name: 'Breadcrumb' });
const never = () => new Promise<never>(() => {});

beforeEach(() => myCode.reset());

afterEach(async () => {
	await cleanup();
	myCode.reset();
});

describe('CommunityPage', () => {
	it('has its title, what it holds, and the way to How community stats work', async () => {
		await render(CommunityPage, { format: null, fetchPredictions: never, readCode: never });
		await expect.element(page.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
		await expect
			.element(
				page.getByText(
					"Charts about OPEN as a whole, never about one player. None of them counts OPEN's players yet."
				)
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'How community stats work' }))
			.toHaveAttribute('href', '/community-stats');
		await expect
			.element(page.getByRole('region', { name: 'How our predictions turned out' }))
			.toBeVisible();
	});

	it.each([
		[null, ''],
		['singles', '?format=singles'],
		['nonsense', '']
	])('goes back to your own Insights with the pick %s', async (format, query) => {
		myCode.code = CODE;
		myCode.status = 'ready';
		await render(CommunityPage, { format, fetchPredictions: never, readCode: never });
		await expect.element(trail().getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights${query}`);
		expect(trail().element().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
			'Community'
		);
	});

	it('holds the place of Insights until the code is read', async () => {
		const read = Promise.withResolvers<string | null>();
		await render(CommunityPage, {
			format: null,
			fetchPredictions: never,
			readCode: () => read.promise
		});
		await expect.element(trail()).toBeVisible();
		expect(trail().element().querySelector('[data-slot="skeleton"]')).not.toBeNull();
		read.resolve(CODE);
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights`);
		expect(trail().element().querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('leaves Insights out for an account with no player', async () => {
		await render(CommunityPage, {
			format: null,
			fetchPredictions: never,
			readCode: async () => null
		});
		await expect
			.poll(() =>
				trail()
					.getByRole('listitem')
					.elements()
					.map((step) => step.textContent?.trim())
			)
			.toEqual(['Home', 'Community']);
	});
});
