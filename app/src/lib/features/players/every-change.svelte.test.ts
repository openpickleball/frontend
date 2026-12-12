import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import EveryChange from './every-change.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange, RatingFormat } from './types.js';

// "All changes": the picked format's rating changes, recounts mixed in. Made-up changes.

const MATCH = buildCode('match', 'D9PW5KXE7RM');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'doubles',
		kind: 'live_update',
		value: 3.3,
		reliability: 60,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-09T09:00:00Z',
		match: null,
		delta: 0.04,
		...more
	};
}

async function shown(
	items: RatingChange[],
	more: { format?: RatingFormat; linkMatches?: boolean } = {}
) {
	const series = new RatingHistorySeries(async () => ({ items, count: items.length }));
	await series.load(buildCode('player', '4RWN8TQ'));
	return render(EveryChange, { series, format: more.format ?? 'doubles', ...more });
}

const section = () => page.getByTestId('every-change');

describe('EveryChange', () => {
	it('lists every change in the picked format, recounts and removals included', async () => {
		await shown([
			change({ kind: 'replay', recordedAt: '2026-11-16T09:00:00Z', delta: null }),
			change({}),
			change({ kind: 'removed', recordedAt: '2026-11-12T09:00:00Z', delta: null }),
			change({ format: 'singles', recordedAt: '2026-11-08T09:00:00Z' })
		]);
		await expect.element(section().getByRole('heading', { name: 'All changes' })).toBeVisible();
		expect(section().getByRole('listitem').elements()).toHaveLength(3);
		await expect.element(section().getByText('Recounted')).toBeVisible();
		await expect.element(section().getByText('Removed', { exact: true })).toBeVisible();
	});

	it('shows one Demonstration label by the title, not one per change', async () => {
		await shown([change({}), change({ recordedAt: '2026-11-08T09:00:00Z' })]);
		await expect
			.element(section().getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
		expect(section().getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
	});

	it('shows each change as sent, as "Rating +0.04"', async () => {
		await shown([
			change({ delta: 0.04 }),
			change({ delta: -0.05, recordedAt: '2026-11-08T09:00:00Z' })
		]);
		const deltas = section()
			.getByTestId('history-delta')
			.elements()
			.map((one) => one.textContent);
		expect(deltas).toEqual(['+0.04', '−0.05']);
		const [up, down] = section().getByTestId('history-delta').elements();
		expect(up.className).toMatch(/text-success/);
		expect(down.className).toMatch(/text-danger/);
		await expect.element(section().getByText('Rating +0.04')).toBeVisible();
	});

	it('colors no change that is zero', async () => {
		await shown([change({ delta: 0 })]);
		const one = section().getByTestId('history-delta').element();
		expect(one.className).not.toMatch(/text-(success|danger)/);
	});

	it('opens the match of an update after a match on your own page only', async () => {
		await shown([change({ match: MATCH }), change({ kind: 'replay', delta: null })], {
			linkMatches: true
		});
		const link = section().getByTestId('history-match-link');
		await expect.element(link).toHaveAttribute('href', `/matches/${MATCH}`);
		expect(section().getByTestId('history-match-link').elements()).toHaveLength(1);
	});

	it("links no match on another player's page", async () => {
		await shown([change({ match: MATCH })]);
		await expect.element(section().getByRole('listitem')).toBeVisible();
		expect(section().getByRole('link').elements()).toHaveLength(0);
	});

	it('says so when the picked format has no change', async () => {
		await shown([change({})], { format: 'singles' });
		await expect.element(section().getByText(/Nothing has changed/)).toBeVisible();
	});

	it('is left out when the history is hidden', async () => {
		const series = new RatingHistorySeries(async () => null);
		await series.load(buildCode('player', '4RWN8TQ'));
		await render(EveryChange, { series, format: 'doubles' });
		await expect.element(section()).not.toBeInTheDocument();
	});
});
