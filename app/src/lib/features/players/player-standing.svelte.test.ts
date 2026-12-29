import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { GroupStandingView } from './group-standing-view.svelte.js';
import PlayerStanding from './player-standing.svelte';
import type { Rating, RatingFormat } from './types.js';

// Where you stand on your own Insights page (frontend#366): a bar from 0 to 100 with a marker at
// the percentile the backend sent, its summary, its table and a link to the rankings. Made-up
// numbers.

function rating(more: Partial<Rating> = {}): Rating {
	return {
		format: 'doubles',
		value: 3.41,
		reliability: 66,
		reliabilityLevel: 'reliable',
		established: true,
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 31,
		lastPlayed: '2026-11-16',
		percentile: 64,
		...more
	};
}

const section = () => page.getByRole('region', { name: 'Where you stand', exact: true });
const marker = () => page.getByTestId('standing-marker').element();
const svg = () => document.querySelector('[data-testid="player-standing"] svg')!;

async function shown(more: Partial<Rating> = {}, format: RatingFormat = 'doubles') {
	await render(PlayerStanding, {
		rating: rating({ format, ...more }),
		format,
		groups: new GroupStandingView()
	});
	await expect.element(section()).toBeVisible();
	await expect
		.poll(() => document.querySelector('[data-testid="player-standing"] svg'))
		.toBeTruthy();
}

describe('Where you stand', () => {
	it('says where the rating stands, as sent, in a summary and the chart caption', async () => {
		await shown();
		const text = 'Your doubles rating is higher than 64% of ranked players.';
		await expect.element(section().getByTestId('chart-summary')).toHaveTextContent(text);
		expect(section().element().querySelector('figcaption')?.textContent).toBe(text);
	});

	it('names Singles when Singles is picked', async () => {
		await shown({ percentile: 12 }, 'singles');
		await expect
			.element(section().getByTestId('chart-summary'))
			.toHaveTextContent('Your singles rating is higher than 12% of ranked players.');
	});

	it('shows one Pilot rating badge when the rating is a demonstration', async () => {
		await shown();
		expect(
			section().getByRole('button', { name: 'Pilot rating, what this means' }).elements()
		).toHaveLength(1);
	});

	it('shows no Pilot rating badge when the rating is not a demonstration', async () => {
		await shown({ demonstration: false });
		expect(
			section().getByRole('button', { name: 'Pilot rating, what this means' }).elements()
		).toHaveLength(0);
	});

	it('links to the rankings in the picked format', async () => {
		await shown();
		await expect
			.element(section().getByRole('link', { name: 'Rankings' }))
			.toHaveAttribute('href', '/players');
	});

	it('links to the Singles rankings when Singles is picked', async () => {
		await shown({}, 'singles');
		await expect
			.element(section().getByRole('link', { name: 'Rankings' }))
			.toHaveAttribute('href', '/players?format=singles');
	});

	it('labels the ends 0 and 100 and the marker with the value', async () => {
		await shown();
		const labels = [...svg().querySelectorAll('text')].map((text) => text.textContent?.trim());
		expect(labels).toEqual(expect.arrayContaining(['0', '100', '64%']));
		expect(svg().getAttribute('aria-hidden')).toBe('true');
	});

	it('holds the same number in See the numbers, opened by keyboard', async () => {
		await shown();
		(section().getByText('See the numbers').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		const table = page.getByRole('table', { name: 'Your doubles rating against ranked players' });
		await expect.element(table).toBeVisible();
		expect(
			table
				.getByRole('columnheader')
				.elements()
				.map((head) => head.textContent?.trim())
		).toEqual(['Format', 'Higher than']);
		expect(table.getByRole('rowheader').element().textContent?.trim()).toBe('Doubles');
		expect(table.getByRole('cell').element().textContent?.trim()).toBe('64%');
	});
});

describe('the marker', () => {
	const middle = () => {
		const box = marker().getBoundingClientRect();
		return box.left + box.width / 2;
	};
	const track = () => page.getByTestId('standing-track').element().getBoundingClientRect();
	const inside = () => {
		const outer = svg().getBoundingClientRect();
		for (const element of [marker(), ...svg().querySelectorAll('text')]) {
			const box = element.getBoundingClientRect();
			expect(box.left).toBeGreaterThanOrEqual(outer.left);
			expect(box.right).toBeLessThanOrEqual(outer.right);
		}
	};

	it('sits at the start of the bar for 0, inside the chart', async () => {
		await shown({ percentile: 0 });
		expect(Math.abs(middle() - track().left)).toBeLessThan(1);
		inside();
		expect(section().getByTestId('chart-summary').element().textContent).toBe(
			'Your doubles rating is higher than 0% of ranked players.'
		);
	});

	it('sits at the end of the bar for 100, inside the chart', async () => {
		await shown({ percentile: 100 });
		expect(Math.abs(middle() - track().right)).toBeLessThan(1);
		inside();
		expect(section().getByTestId('chart-summary').element().textContent).toBe(
			'Your doubles rating is higher than 100% of ranked players.'
		);
	});

	it('sits 64% of the way along for 64', async () => {
		await shown();
		const { left, width } = track();
		expect(Math.abs(middle() - (left + width * 0.64))).toBeLessThan(1);
		inside();
	});
});

describe('nothing to show', () => {
	it('draws nothing when the backend sent no percentile', async () => {
		await render(PlayerStanding, {
			rating: rating({ percentile: null }),
			format: 'doubles',
			groups: new GroupStandingView()
		});
		expect(page.getByRole('heading', { name: 'Where you stand' }).elements()).toHaveLength(0);
		expect(document.querySelector('[data-testid="player-standing"]')).toBeNull();
	});

	it('draws nothing when there is no rating in the format', async () => {
		await render(PlayerStanding, {
			rating: null,
			format: 'doubles',
			groups: new GroupStandingView()
		});
		expect(page.getByRole('heading', { name: 'Where you stand' }).elements()).toHaveLength(0);
		expect(document.querySelector('[data-testid="player-standing"]')).toBeNull();
	});
});
