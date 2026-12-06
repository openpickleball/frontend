import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import OtherChanges from './other-changes.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange, RatingFormat } from './types.js';

// "Other changes": the picked format's rating changes that no live update made. Made-up changes.

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.3,
		reliability: 60,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: '2026-11-09T09:00:00Z',
		match: null,
		delta: 0.05,
		...more
	};
}

async function shown(items: RatingChange[], format: RatingFormat = 'doubles') {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	return render(OtherChanges, { series, format });
}

const section = () => page.getByTestId('other-changes');

describe('OtherChanges', () => {
	it('lists the changes that are not live updates, and not the live ones', async () => {
		await shown([
			change({ kind: 'replay', recordedAt: '2026-11-16T09:00:00Z', delta: null }),
			change({}),
			change({ kind: 'removed', recordedAt: '2026-11-12T09:00:00Z', delta: null })
		]);
		await expect.element(section().getByRole('heading', { name: 'Other changes' })).toBeVisible();
		expect(section().getByRole('listitem').elements()).toHaveLength(2);
		await expect.element(section().getByText('Recounted')).toBeVisible();
	});

	it('is left out when every change was a live update', async () => {
		const screen = await shown([change({}), change({ recordedAt: '2026-11-10T09:00:00Z' })]);
		await expect.element(section()).not.toBeInTheDocument();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('is left out when the picked format has none', async () => {
		await shown([change({ format: 'doubles', kind: 'replay', delta: null })], 'singles');
		await expect.element(section()).not.toBeInTheDocument();
	});

	it('is left out when the history is hidden', async () => {
		const series = new RatingHistorySeries(async () => null);
		await series.load(buildCode('player', '4RWN8TQ'));
		await render(OtherChanges, { series, format: 'doubles' });
		await expect.element(section()).not.toBeInTheDocument();
	});
});
