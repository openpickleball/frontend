import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import RecordStrip from './record-strip.svelte';
import { STATS, formatStats, loadedStats, statsFailure } from './stats-testing.js';

/** An element's text with its white space collapsed, as a reader hears it. */
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

const rows = () => page.getByTestId('record').getByRole('listitem');

describe('RecordStrip', () => {
	it('shows one row per format, in order, with Wins, Losses and Played as sent', async () => {
		await render(RecordStrip, { view: await loadedStats(STATS) });
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Your record' }))
			.toBeVisible();
		expect(rows().elements().map(text)).toEqual([
			'Singles Wins 1 Losses 1 Played 2',
			'Doubles Wins 3 Losses 1 Played 5'
		]);
		// A tied match counts as played and as neither: 3 and 1 of 5 is shown as it came.
		const doubles = rows().elements()[1];
		expect([...doubles.querySelectorAll('dt')].map(text)).toEqual(['Wins', 'Losses', 'Played']);
		expect([...doubles.querySelectorAll('dd')].map(text)).toEqual(['3', '1', '5']);
	});

	it('adds nothing up across formats and links nowhere', async () => {
		const screen = await render(RecordStrip, { view: await loadedStats(STATS) });
		expect(screen.container.textContent).not.toMatch(/total|all formats/i);
		expect(screen.container.querySelectorAll('a')).toHaveLength(0);
	});

	it('shows the Demonstration badge while the stats are a demonstration', async () => {
		await render(RecordStrip, { view: await loadedStats(STATS) });
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
	});

	it('has no Demonstration badge once the backend says otherwise', async () => {
		const formats = STATS.formats.map((f) => ({ ...f, demonstration: false }));
		await render(RecordStrip, {
			view: await loadedStats({ demonstration: false, formats })
		});
		await expect.element(rows().first()).toBeVisible();
		await expect.element(page.getByText('Demonstration', { exact: true })).not.toBeInTheDocument();
	});

	it('says so while it loads', async () => {
		await render(RecordStrip, { view: await loadedStats('loading') });
		await expect.element(page.getByRole('status')).toHaveTextContent('Loading your record…');
	});

	it('says in one line, with no alert, when it fails', async () => {
		await render(RecordStrip, { view: await loadedStats(statsFailure()) });
		await expect.element(page.getByText("We can't load your record right now.")).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('is left out, with no word about why, on a 404', async () => {
		const screen = await render(RecordStrip, { view: await loadedStats(null) });
		expect(screen.container.querySelector('section')).toBeNull();
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('says when no match has counted yet', async () => {
		await render(RecordStrip, { view: await loadedStats({ demonstration: true, formats: [] }) });
		await expect.element(page.getByText('No counted matches yet.')).toBeVisible();
	});

	it('speaks about another player when given a name', async () => {
		await render(RecordStrip, { view: await loadedStats('loading'), name: 'Oren Quill' });
		await expect.element(page.getByRole('status')).toHaveTextContent('Loading the record…');
	});

	it('titles another player\'s record "Record"', async () => {
		await render(RecordStrip, { view: await loadedStats(STATS), name: 'Oren Quill' });
		await expect.element(page.getByRole('heading', { level: 2, name: 'Record' })).toBeVisible();
	});

	it("says another player's record failed without saying yours", async () => {
		await render(RecordStrip, { view: await loadedStats(statsFailure()), name: 'Oren Quill' });
		await expect.element(page.getByText("We can't load this record right now.")).toBeVisible();
	});

	it('fits a 320px phone with no sideways scroll', async () => {
		await page.viewport(320, 640);
		const many = {
			demonstration: true,
			formats: [
				formatStats({ format: 'doubles', matchesPlayed: 12345, wins: 6789, losses: 5555 }),
				formatStats({ format: 'mixed_doubles', matchesPlayed: 212, wins: 121, losses: 90 }),
				formatStats({ format: 'doubles_women' }),
				formatStats({ format: 'doubles_men' }),
				formatStats({ format: 'singles' })
			]
		};
		const screen = await render(RecordStrip, { view: await loadedStats(many) });
		await expect.element(rows().first()).toBeVisible();
		const root = screen.container as HTMLElement;
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});

	describe('Singles and Doubles first, then the doubles breakdown', () => {
		const ALL = {
			demonstration: true,
			formats: [
				formatStats({ format: 'mixed_doubles', wins: 7 }),
				formatStats({ format: 'doubles', wins: 9 }),
				formatStats({ format: 'doubles_women', wins: 2 }),
				formatStats({ format: 'singles', wins: 4 })
			]
		};
		const names = (list: Element | undefined) =>
			[...(list?.querySelectorAll(':scope > li') ?? [])].map(
				(row) => row.querySelector('span')?.textContent
			);

		it('lists Singles and Doubles, then the breakdown under its own group label', async () => {
			const screen = await render(RecordStrip, { view: await loadedStats(ALL) });
			await expect.element(page.getByTestId('record')).toBeVisible();
			expect(names(page.getByTestId('record').element())).toEqual(['Singles', 'Doubles']);
			const label = page.getByRole('heading', { level: 3, name: 'Doubles breakdown' });
			await expect.element(label).toBeVisible();
			expect(label.element().className).toContain('text-base');
			expect(names(page.getByTestId('record-breakdown').element())).toEqual([
				'Mixed doubles',
				"Women's doubles"
			]);
			// The label comes after the main rows.
			const main = page.getByTestId('record').element();
			expect(
				main.compareDocumentPosition(label.element()) & Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();
			expect(screen.container.querySelectorAll('h2')).toHaveLength(1);
		});

		it('has no breakdown label when the player has no breakdown format', async () => {
			await render(RecordStrip, { view: await loadedStats(STATS) });
			await expect.element(page.getByTestId('record')).toBeVisible();
			await expect.element(page.getByText('Doubles breakdown')).not.toBeInTheDocument();
		});

		it("leaves the breakdown out with breakdown off, as on another player's profile", async () => {
			await render(RecordStrip, { view: await loadedStats(ALL), breakdown: false });
			await expect.element(page.getByTestId('record')).toBeVisible();
			expect(names(page.getByTestId('record').element())).toEqual(['Singles', 'Doubles']);
			await expect.element(page.getByText('Doubles breakdown')).not.toBeInTheDocument();
			await expect.element(page.getByText('Mixed doubles')).not.toBeInTheDocument();
		});

		it('says no counted matches when only breakdown formats came and breakdown is off', async () => {
			const only = { demonstration: true, formats: [formatStats({ format: 'mixed_doubles' })] };
			await render(RecordStrip, { view: await loadedStats(only), breakdown: false });
			await expect.element(page.getByText('No counted matches yet.')).toBeVisible();
		});
	});
});
