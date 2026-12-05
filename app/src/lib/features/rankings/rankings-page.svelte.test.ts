import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
import RankingsPage from './rankings-page.svelte';
import { EVERYWHERE, type RankingArea, type RankingEntry, type RankingFormat } from './rankings.js';
import { deferred, rankingEntry, rankingPage } from './testing.js';

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });
const range = (from: number, to: number): RankingEntry[] =>
	Array.from({ length: to - from }, (_, index) => rankingEntry(from + index + 1));

/** 30 made-up players: 25 on the first page, 5 on the second. */
const thirty: RankingFetcher = async (_format, _area, offset) =>
	offset === 0
		? rankingPage(range(0, 25), { hasMore: true })
		: rankingPage(range(25, 30), { hasMore: false });

async function show(
	fetch: RankingFetcher,
	props: { format?: RankingFormat; area?: RankingArea; onpick?: () => void } = {}
) {
	const feed = new RankingFeed(fetch);
	const screen = await render(RankingsPage, {
		feed,
		format: props.format ?? 'doubles',
		area: props.area ?? EVERYWHERE,
		onpick: props.onpick
	});
	return { feed, screen };
}

const rows = () => page.getByRole('list', { name: /rankings$/ }).getByRole('listitem');

describe('RankingsPage', () => {
	it('has the title, the format picker on Doubles, and the date of the update', async () => {
		await show(thirty);
		await expect.element(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Singles' })).not.toBeChecked();
		await expect.element(page.getByText('Updated 2 Dec 2026')).toBeVisible();
		// Only the two official formats.
		expect(page.getByRole('radio').elements()).toHaveLength(2);
	});

	it('shows no date when the backend has none', async () => {
		await show(async () => rankingPage(range(0, 2), { asOf: null }));
		await expect.element(rows().nth(1)).toBeVisible();
		expect(document.body.textContent).not.toContain('Updated');
	});

	it('lists each row as sent: rank, name linking the profile, rating and reliability', async () => {
		await show(async () =>
			rankingPage([
				rankingEntry(1, { code: 'P-AAAA-AAA1', displayName: 'Wren Hollis', rating: 4.1 }),
				rankingEntry(2, { code: 'P-BBBB-BBB2', rating: 3.9, reliability: 71.6 }),
				rankingEntry(2, { code: 'P-CCCC-CCC3', rating: 3.9, importedReliability: 30 }),
				rankingEntry(4, { code: 'P-DDDD-DDD4', rating: 3.7, reliability: 45, provisional: true })
			])
		);
		const list = page.getByRole('list', { name: 'Doubles rankings' });
		await expect.element(list).toBeVisible();
		expect(
			rows()
				.elements()
				.map((row) => row.querySelector('[data-testid="rank"]')?.textContent?.trim())
		).toEqual(['1', '2', '2', '4']);
		const first = page.getByRole('link', { name: /Wren Hollis/ });
		await expect.element(first).toHaveAttribute('href', '/players/P-AAAA-AAA1');
		await expect.element(rows().nth(0)).toMatchTextContent('4.10');
		// Reliability is a meter, named with its value and level, not plain text.
		await expect
			.element(rows().nth(1).getByRole('img', { name: 'Reliability 72 out of 100, reliable' }))
			.toBeVisible();
		expect(rows().nth(1).element().textContent).not.toContain('Reliability 72 out of 100');
		await expect
			.element(rows().nth(2))
			.toMatchTextContent('Reliability from an external rating 30 out of 100');
		expect(rows().nth(1).element().textContent).not.toContain('external');
		await expect.element(rows().nth(3)).toMatchTextContent('May still change');
		await expect
			.element(
				rows().nth(3).getByRole('img', { name: 'Reliability 45 out of 100, not yet reliable' })
			)
			.toBeVisible();
		expect(rows().nth(0).element().textContent).not.toContain('May still change');
	});

	it('says the figures are demonstration ones, and never calls them OPEN rankings', async () => {
		await show(thirty);
		const notice = page.getByTestId('demonstration-notice');
		await expect.element(notice).toMatchTextContent('Demonstration figures');
		await expect
			.element(notice)
			.toMatchTextContent(
				'These ranks and ratings are demonstration figures while the rating method is being built.'
			);
		expect(document.body.textContent).not.toMatch(/OPEN (ranking|rating)/i);
	});

	it('says how deep a ranking goes, and links the privacy settings', async () => {
		await show(thirty);
		await expect
			.element(page.getByText('Rankings list at most the top 100 players.'))
			.toBeVisible();
		await expect
			.element(page.getByText('You choose whether you appear in rankings in', { exact: false }))
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Privacy settings' }))
			.toHaveAttribute('href', '/profile/privacy');
	});

	it('shows a loading state while the first page loads', async () => {
		const slow = deferred<ReturnType<typeof rankingPage>>();
		await show(() => slow.promise);
		await expect
			.element(page.getByRole('status').getByText('Loading rankings…'))
			.toBeInTheDocument();
		slow.resolve(rankingPage(range(0, 2)));
		await expect.element(rows().nth(1)).toBeVisible();
	});

	it.each([
		['network', "You're offline.", 'Rankings need a connection. Check it, then try again.'],
		[
			'throttled',
			"Rankings didn't load.",
			'Too many requests in a short time. Wait a minute, then try again.'
		],
		[
			'server',
			"Rankings didn't load.",
			'Something went wrong on our side. Wait a moment, then try again.'
		]
	] as const)('explains a %s failure, with Try again', async (kind, title, text) => {
		await show(async () => {
			throw failure(kind);
		});
		await expect.element(page.getByText(title)).toBeVisible();
		await expect.element(page.getByText(text)).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
	});

	it('links Sign in when signed out, with no Try again', async () => {
		await show(async () => {
			throw failure('unauthenticated');
		});
		await expect.element(page.getByText("You're not signed in.")).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/account/login');
		await expect.element(page.getByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
	});

	it('loads again on Try again by keyboard, then focuses the section', async () => {
		let fail = true;
		await show(async (format, area, offset) => {
			if (fail) throw failure();
			return thirty(format, area, offset);
		});
		const again = page.getByRole('button', { name: 'Try again' });
		await expect.element(again).toBeVisible();
		fail = false;
		(again.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(rows().nth(24)).toBeVisible();
		expect(document.activeElement?.tagName).toBe('SECTION');
	});

	it('says no one is ranked yet in the format, with no area', async () => {
		await show(async () => rankingPage([]), { format: 'singles' });
		await expect
			.element(page.getByRole('status').getByText('No one is ranked in Singles yet.'))
			.toBeVisible();
		await expect.element(page.getByTestId('demonstration-notice')).not.toBeInTheDocument();
	});

	it('says no one is ranked in Doubles yet', async () => {
		await show(async () => rankingPage([]));
		await expect.element(page.getByText('No one is ranked in Doubles yet.')).toBeVisible();
	});

	it('says no one is ranked in the area yet', async () => {
		await show(async () => rankingPage([]), { area: { region: 'Quenmarch', city: '' } });
		await expect.element(page.getByText('No one is ranked in this area yet.')).toBeVisible();
	});

	it('says when an area has too few players, with no list', async () => {
		await show(async () => rankingPage([], { areaTooSmall: true }), {
			area: { region: 'Quenmarch', city: 'Zorvale' }
		});
		await expect
			.element(
				page
					.getByRole('status')
					.getByText(
						'Too few players in this area to rank them. Try a larger area, or show everywhere.'
					)
			)
			.toBeVisible();
		await expect.element(page.getByRole('list', { name: /rankings$/ })).not.toBeInTheDocument();
	});

	it('appends the next page with Show more by keyboard, then focuses its first row', async () => {
		await show(thirty);
		await expect.element(rows().nth(24)).toBeVisible();
		const more = page.getByRole('button', { name: 'Show more' });
		(more.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(rows().nth(29)).toBeVisible();
		expect(document.activeElement).toBe(rows().nth(25).getByRole('link').element());
		await expect.element(more).not.toBeInTheDocument();
		await expect
			.element(page.getByText('Rankings list at most the top 100 players.'))
			.toBeVisible();
	});

	it('moves no focus when a Show more answer lands after a newer pick', async () => {
		const slow = deferred<ReturnType<typeof rankingPage>>();
		await show(async (format, _area, offset) => {
			if (offset > 0) return slow.promise;
			return format === 'doubles'
				? rankingPage(range(0, 25), { hasMore: true })
				: rankingPage(range(0, 3), { hasMore: false });
		});
		await expect.element(rows().nth(24)).toBeVisible();
		(page.getByRole('button', { name: 'Show more' }).element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await userEvent.click(page.getByRole('radio', { name: 'Singles' }));
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Singles everywhere' }))
			.toBeVisible();
		await expect.poll(() => rows().elements().length).toBe(3);
		const singles = page.getByRole('radio', { name: 'Singles' }).element();
		expect(document.activeElement).toBe(singles);
		// The old Doubles answer lands last, after Singles ended with nothing more.
		slow.resolve(rankingPage(range(25, 50)));
		await new Promise((done) => setTimeout(done, 50));
		expect(document.activeElement).toBe(singles);
		expect(rows().elements()).toHaveLength(3);
	});

	it('shows a player repeated across two pages twice, as sent', async () => {
		const first = range(0, 25);
		await show(async (_format, _area, offset) =>
			offset === 0
				? rankingPage(first, { hasMore: true })
				: rankingPage([first[24], rankingEntry(26)])
		);
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(rows().nth(26)).toBeVisible();
		expect(rows().elements()).toHaveLength(27);
		expect(rows().nth(25).getByRole('link').element().getAttribute('href')).toBe(
			rows().nth(24).getByRole('link').element().getAttribute('href')
		);
	});

	it.each([
		['network', "You're offline.", 'More players need a connection.'],
		['throttled', "More players didn't load.", 'Too many requests in a short time.'],
		['server', "More players didn't load.", 'Something went wrong on our side.'],
		['unauthenticated', "You're not signed in.", 'to see more players.']
	] as const)('keeps the rows when Show more fails (%s)', async (kind, title, text) => {
		await show(async (_format, _area, offset) => {
			if (offset > 0) throw failure(kind);
			return rankingPage(range(0, 25), { hasMore: true });
		});
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(page.getByText(title)).toBeVisible();
		await expect.element(page.getByText(text, { exact: false })).toBeVisible();
		expect(rows().elements()).toHaveLength(25);
		await expect.element(page.getByRole('button', { name: 'Show more' })).toBeVisible();
	});

	it('loads Singles when picked, and reports the pick', async () => {
		const asked: string[] = [];
		const onpick = vi.fn();
		await show(
			async (format) => {
				asked.push(format);
				return rankingPage(range(0, 2));
			},
			{ onpick }
		);
		await expect.element(rows().nth(1)).toBeVisible();
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect.element(page.getByRole('list', { name: 'Singles rankings' })).toBeVisible();
		expect(asked).toEqual(['doubles', 'singles']);
		expect(onpick).toHaveBeenLastCalledWith('singles', EVERYWHERE);
	});

	it('loads an area from the form, trimmed, and Show everywhere clears it', async () => {
		const asked: RankingArea[] = [];
		await show(async (_format, area) => {
			asked.push(area);
			return rankingPage(range(0, 6));
		});
		await expect
			.element(page.getByRole('button', { name: 'Show everywhere' }))
			.not.toBeInTheDocument();
		await page.getByRole('textbox', { name: 'Region' }).fill('  Quenmarch ');
		await page.getByRole('button', { name: 'Show', exact: true }).click();
		await expect.element(page.getByRole('button', { name: 'Show everywhere' })).toBeVisible();
		expect(asked).toEqual([EVERYWHERE, { region: 'Quenmarch', city: '' }]);
		await page.getByRole('button', { name: 'Show everywhere' }).click();
		await expect.element(page.getByRole('textbox', { name: 'Region' })).toHaveValue('');
		await expect.element(page.getByRole('textbox', { name: 'City' })).toHaveValue('');
		expect(asked).toEqual([EVERYWHERE, { region: 'Quenmarch', city: '' }, EVERYWHERE]);
		await expect
			.element(page.getByRole('button', { name: 'Show everywhere' }))
			.not.toBeInTheDocument();
	});

	it('opens with the area it is given in the fields', async () => {
		await show(async () => rankingPage(range(0, 6)), {
			area: { region: 'Quenmarch', city: 'Harrowmere' }
		});
		await expect.element(page.getByRole('textbox', { name: 'Region' })).toHaveValue('Quenmarch');
		await expect.element(page.getByRole('textbox', { name: 'City' })).toHaveValue('Harrowmere');
	});

	it('asks for the region of a city, focuses Region and sends nothing', async () => {
		const asked: RankingArea[] = [];
		await show(async (_format, area) => {
			asked.push(area);
			return rankingPage(range(0, 2));
		});
		await expect.element(rows().nth(1)).toBeVisible();
		const city = page.getByRole('textbox', { name: 'City' });
		await city.fill('Zorvale');
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText('Enter the region this city is in.')).toBeVisible();
		await expect.element(city).toHaveAttribute('aria-invalid', 'true');
		await expect.element(city).toHaveAccessibleDescription('Enter the region this city is in.');
		expect(document.activeElement).toBe(page.getByRole('textbox', { name: 'Region' }).element());
		expect(asked).toEqual([EVERYWHERE]);
		// A region clears it.
		await page.getByRole('textbox', { name: 'Region' }).fill('Quenmarch');
		await page.getByRole('button', { name: 'Show', exact: true }).click();
		await expect
			.element(page.getByText('Enter the region this city is in.'))
			.not.toBeInTheDocument();
		expect(asked).toEqual([EVERYWHERE, { region: 'Quenmarch', city: 'Zorvale' }]);
	});

	it('limits each field to 100 characters', async () => {
		await show(thirty);
		await expect
			.element(page.getByRole('textbox', { name: 'Region' }))
			.toHaveAttribute('maxlength', '100');
		await expect
			.element(page.getByRole('textbox', { name: 'City' }))
			.toHaveAttribute('maxlength', '100');
	});

	it('fits 320px with a long name, with no sideways scroll', async () => {
		await page.viewport(320, 640);
		try {
			const { screen } = await show(async () =>
				rankingPage([
					rankingEntry(1, {
						displayName: 'Maximiliana Featherstonehaugh-Abernathy-Wyndham',
						importedReliability: 30,
						provisional: true
					}),
					rankingEntry(100, { displayName: 'W'.repeat(80) })
				])
			);
			await expect.element(rows().nth(1)).toBeVisible();
			const column = screen.container as HTMLElement;
			expect(column.scrollWidth).toBeLessThanOrEqual(320);
			expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
				document.documentElement.clientWidth
			);
			for (const control of [
				page.getByRole('button', { name: 'Show', exact: true }),
				page.getByRole('textbox', { name: 'Region' }),
				rows().nth(0).getByRole('link')
			]) {
				expect(control.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
			}
			// The meter sits inside its row, next to the rating or below it, never past the edge.
			for (const index of [0, 1]) {
				const row = rows().nth(index).element().getBoundingClientRect();
				const meter = rows().nth(index).getByRole('img').element().getBoundingClientRect();
				expect(meter.right).toBeLessThanOrEqual(row.right);
				expect(meter.left).toBeGreaterThanOrEqual(row.left);
			}
		} finally {
			await page.viewport(1280, 800);
		}
	});
});
