import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import FormatStats from './format-stats.svelte';
import { STATS, STATS_CODE, formatStats, loadedStats, statsFailure } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';

/** An element's text with its white space collapsed, as a reader hears it. */
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

const blocks = () => page.getByTestId('format-stats').getByRole('listitem');
/** Each term and its figure in a block, as "Term: figure". */
const figures = (block: Element) =>
	[...block.querySelectorAll('dl > div')].map(
		(pair) => `${text(pair.querySelector('dt')!)}: ${text(pair.querySelector('dd')!)}`
	);

describe('FormatStats', () => {
	it('shows a block per format, in order, each titled with its format', async () => {
		await render(FormatStats, { view: await loadedStats(STATS) });
		await expect.element(page.getByRole('heading', { level: 2, name: 'Stats' })).toBeVisible();
		expect(
			page
				.getByRole('heading', { level: 3 })
				.elements()
				.map((h) => text(h))
		).toEqual(['Doubles', 'Singles']);
	});

	it('shows every figure as sent, with the reliability next to each mean rating', async () => {
		await render(FormatStats, { view: await loadedStats(STATS) });
		const doubles = blocks().elements()[0];
		expect(figures(doubles)).toEqual([
			'Played: 5',
			'Won: 3',
			'Lost: 1',
			'Points won: 53.3%',
			'Points won per game: 9.5',
			'Points lost per game: 8.3',
			'Average partner rating: 3.51 Reliability: 62 out of 100',
			'Average opponent rating: 3.41 Reliability: 70 out of 100'
		]);
	});

	it('shows singles with no partner or opponent mean', async () => {
		await render(FormatStats, { view: await loadedStats(STATS) });
		const singles = blocks().elements()[1];
		expect(figures(singles)).toEqual([
			'Played: 2',
			'Won: 1',
			'Lost: 1',
			'Points won: 53.3%',
			'Points won per game: 9.5',
			'Points lost per game: 8.3'
		]);
	});

	it('leaves a null figure out, never showing it as 0', async () => {
		const formats = [
			formatStats({
				matchesPlayed: 1,
				wins: 0,
				losses: 0,
				pointsWonPercentage: null,
				averagePointsWonPerGame: null,
				averagePointsLostPerGame: null,
				averagePartnerRating: null,
				averagePartnerReliability: null
			})
		];
		await render(FormatStats, { view: await loadedStats({ demonstration: true, formats }) });
		const [block] = blocks().elements();
		expect(figures(block)).toEqual([
			'Played: 1',
			'Won: 0',
			'Lost: 0',
			'Average opponent rating: 3.41 Reliability: 70 out of 100'
		]);
	});

	it('never shows a mean rating without its reliability', async () => {
		const formats = [formatStats({ averagePartnerReliability: null })];
		await render(FormatStats, { view: await loadedStats({ demonstration: true, formats }) });
		const [block] = blocks().elements();
		expect(figures(block).some((line) => line.startsWith('Average partner rating'))).toBe(false);
	});

	it('labels the section once as a demonstration while the backend says so', async () => {
		await render(FormatStats, { view: await loadedStats(STATS) });
		await expect
			.element(page.getByRole('button', { name: 'Demonstration, what this means' }))
			.toBeVisible();
		expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
		for (const block of blocks().elements()) {
			expect(text(block)).not.toContain('Demonstration');
		}
	});

	it('has no Demonstration label once the backend says otherwise', async () => {
		const formats = STATS.formats.map((f) => ({ ...f, demonstration: false }));
		await render(FormatStats, { view: await loadedStats({ demonstration: false, formats }) });
		await expect.element(blocks().first()).toBeVisible();
		await expect.element(page.getByText('Demonstration', { exact: true })).not.toBeInTheDocument();
	});

	it('says so while it loads', async () => {
		await render(FormatStats, { view: await loadedStats('loading') });
		await expect.element(page.getByRole('status')).toHaveTextContent('Loading your stats…');
	});

	it('offers Try again when it fails, and loads again', async () => {
		let calls = 0;
		const view = new PlayerStatsView(async () => {
			calls++;
			if (calls === 1) throw statsFailure('server');
			return STATS;
		});
		await view.load(STATS_CODE);
		await render(FormatStats, { view });
		await expect.element(page.getByText("Your stats didn't load.")).toBeVisible();
		await expect.element(page.getByText(/Something went wrong on our side/)).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(blocks().first()).toBeVisible();
		expect(calls).toBe(2);
	});

	it('puts focus on the section once Try again settles, not on the page body', async () => {
		let calls = 0;
		const view = new PlayerStatsView(async () => {
			calls++;
			if (calls === 1) throw statsFailure('server');
			return STATS;
		});
		await view.load(STATS_CODE);
		await render(FormatStats, { view });
		const retry = page.getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(blocks().first()).toBeVisible();
		const section = page.getByRole('region', { name: 'Stats' }).element();
		await expect.poll(() => document.activeElement).toBe(section);
	});

	it('keeps focus on the section when Try again fails again', async () => {
		await render(FormatStats, { view: await loadedStats(statsFailure('server')) });
		const retry = page.getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		const section = page.getByRole('region', { name: 'Stats' });
		await expect.poll(() => document.activeElement).toBe(section.element());
	});

	it('says when the player is offline', async () => {
		await render(FormatStats, { view: await loadedStats(statsFailure('network')) });
		await expect.element(page.getByText("You're offline.")).toBeVisible();
		await expect.element(page.getByText(/Your stats need a connection/)).toBeVisible();
	});

	it('asks the player to wait after too many requests', async () => {
		await render(FormatStats, { view: await loadedStats(statsFailure('throttled')) });
		await expect.element(page.getByText(/Too many requests in a short time/)).toBeVisible();
	});

	it('is left out, with no word about why, on a 404', async () => {
		const screen = await render(FormatStats, { view: await loadedStats(null) });
		expect(screen.container.querySelector('section')).toBeNull();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('says when no match has counted yet', async () => {
		await render(FormatStats, { view: await loadedStats({ demonstration: true, formats: [] }) });
		await expect.element(page.getByText('No counted matches yet.')).toBeVisible();
	});

	it('speaks about another player when given a name', async () => {
		await render(FormatStats, { view: await loadedStats(statsFailure()), name: 'Oren Quill' });
		await expect.element(page.getByText("These stats didn't load.")).toBeVisible();
		await expect.element(page.getByText(/your/i)).not.toBeInTheDocument();
	});

	it('fits a 320px phone with no sideways scroll', async () => {
		await page.viewport(320, 640);
		const screen = await render(FormatStats, { view: await loadedStats(STATS) });
		await expect.element(blocks().first()).toBeVisible();
		const root = screen.container as HTMLElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});

	describe('Doubles and Singles first, then the doubles breakdown', () => {
		const ALL = {
			demonstration: true,
			formats: [
				formatStats({ format: 'doubles_men' }),
				formatStats({ format: 'doubles' }),
				formatStats({ format: 'mixed_doubles' }),
				formatStats({
					format: 'singles',
					averagePartnerRating: null,
					averagePartnerReliability: null,
					averageOpponentRating: null,
					averageOpponentReliability: null
				})
			]
		};
		const h3s = () =>
			page
				.getByRole('heading', { level: 3 })
				.elements()
				.map((h) => text(h));

		it('shows Doubles and Singles as groups, then the breakdown under one quieter label', async () => {
			await render(FormatStats, { view: await loadedStats(ALL) });
			await expect.element(blocks().first()).toBeVisible();
			expect(h3s()).toEqual(['Doubles', 'Singles', 'Doubles breakdown']);
			const breakdown = page.getByRole('group', { name: 'Doubles breakdown' });
			const formats = breakdown
				.getByTestId('breakdown-format')
				.elements()
				.map((name) => text(name));
			expect(formats).toEqual(['Mixed doubles', "Men's doubles"]);
			// Each breakdown block keeps its figures. The section's one label is by the title.
			const [mixed] = breakdown.getByRole('listitem').elements();
			expect(figures(mixed)[0]).toBe('Played: 5');
			expect(text(mixed)).not.toContain('Demonstration');
		});

		it('has no breakdown label when the player has no breakdown format', async () => {
			await render(FormatStats, { view: await loadedStats(STATS) });
			await expect.element(blocks().first()).toBeVisible();
			expect(h3s()).toEqual(['Doubles', 'Singles']);
		});

		it("leaves the breakdown out with breakdown off, as on another player's profile", async () => {
			await render(FormatStats, { view: await loadedStats(ALL), breakdown: false });
			await expect.element(blocks().first()).toBeVisible();
			expect(h3s()).toEqual(['Doubles', 'Singles']);
			await expect.element(page.getByText('Mixed doubles')).not.toBeInTheDocument();
		});
	});

	describe('with one picked format (frontend#408)', () => {
		it("shows that format's block alone, with no format heading, and labelled Demonstration by the Stats title", async () => {
			await render(FormatStats, { view: await loadedStats(STATS), format: 'singles' });
			await expect.element(blocks().first()).toBeVisible();
			expect(blocks().elements()).toHaveLength(1);
			expect(blocks().element().getAttribute('data-format')).toBe('singles');
			expect(page.getByRole('heading', { level: 3 }).elements()).toHaveLength(0);
			const region = page.getByRole('region', { name: 'Stats' }).element();
			expect(region.querySelector('h2')?.parentElement?.textContent).toContain('Demonstration');
			expect(page.getByText('Demonstration', { exact: true }).elements()).toHaveLength(1);
		});

		it('says so when no match in it counted yet', async () => {
			await render(FormatStats, { view: await loadedStats(STATS), format: 'mixed_doubles' });
			await expect.element(page.getByText('No counted Mixed doubles matches yet.')).toBeVisible();
			await expect.element(page.getByTestId('format-stats')).not.toBeInTheDocument();
		});

		it('says so for Singles when the player has no singles match, and keeps Singles pickable', async () => {
			const view = await loadedStats({
				demonstration: true,
				formats: [formatStats({ format: 'doubles' })]
			});
			await render(FormatStats, { view, format: 'singles' });
			await expect.element(page.getByText('No counted Singles matches yet.')).toBeVisible();
			await expect.element(page.getByTestId('format-stats')).not.toBeInTheDocument();
		});

		it('says no match has counted yet when none has in any format', async () => {
			await render(FormatStats, {
				view: await loadedStats({ demonstration: true, formats: [] }),
				format: 'doubles'
			});
			await expect.element(page.getByText('No counted matches yet.')).toBeVisible();
		});
	});
});
