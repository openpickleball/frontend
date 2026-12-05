import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { RankingFeed, type RankingFetcher } from './ranking-feed.svelte.js';
import RankingsPage from './rankings-page.svelte';
import { AREA_BUDGET, areaControl, type AreaChoice } from './area.js';
import type { RankingArea, RankingEntry, RankingFormat } from './rankings.js';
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

/** No place by default: the player gave no region, so there is no Area picker. */
const NOWHERE = { region: '', city: '' };

async function show(
	fetch: RankingFetcher,
	props: {
		format?: RankingFormat;
		area?: AreaChoice;
		place?: { region: string; city: string };
		onpick?: (format: RankingFormat, area: AreaChoice) => void;
	} = {}
) {
	const feed = new RankingFeed(fetch);
	const screen = await render(RankingsPage, {
		feed,
		format: props.format ?? 'doubles',
		area: props.area ?? 'everywhere',
		readPlace: async () => props.place ?? NOWHERE,
		onpick: props.onpick
	});
	return { feed, screen };
}

const rows = () => page.getByRole('list', { name: /rankings/ }).getByRole('listitem');

describe('RankingsPage', () => {
	it('has the title and the format picker on Doubles, with no update date', async () => {
		await show(thirty);
		await expect.element(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Singles' })).not.toBeChecked();
		// No date of the last replay: the list moves between replays (owner decision).
		expect(page.getByTestId('rankings-updated').elements()).toHaveLength(0);
		expect(document.body.textContent).not.toMatch(/Updated|2026/);
		// Only the two official formats.
		expect(page.getByRole('radio').elements()).toHaveLength(2);
		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings' }))
			.toBeVisible();
		// No region, so no area to pick, and never a place to type.
		expect(page.getByRole('textbox').elements()).toHaveLength(0);
		expect(page.getByTestId('area-picker').elements()).toHaveLength(0);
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

	it('says no one is ranked yet in Singles', async () => {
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
		await show(async (format, area, offset) => {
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
			.element(page.getByRole('heading', { level: 2, name: 'Singles rankings' }))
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
		expect(onpick).toHaveBeenLastCalledWith('singles', 'everywhere');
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
			for (const control of [rows().nth(0).getByRole('link')]) {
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
	describe('the Area picker', () => {
		/** Records each area asked for, with 2 rows, or too small for any area but everywhere. */
		function recording(tooSmall = false) {
			const asked: RankingArea[] = [];
			const fetch: RankingFetcher = async (_format, area) => {
				asked.push(area);
				if (tooSmall && area.region) return rankingPage([], { areaTooSmall: true });
				return rankingPage(range(0, 2));
			};
			return { asked, fetch };
		}

		const pills = () =>
			page
				.getByRole('group', { name: 'Area' })
				.getByRole('radio')
				.elements()
				.map((radio) => radio.textContent?.trim());

		it('is a segmented control for short names, Everywhere first, and picks the area', async () => {
			const { asked, fetch } = recording();
			const onpick = vi.fn();
			await show(fetch, { place: { region: 'Ohio', city: 'Reno' }, onpick });
			await expect.element(page.getByRole('group', { name: 'Area' })).toBeVisible();
			expect(pills()).toEqual(['Everywhere', 'Ohio', 'Reno']);
			await expect.element(page.getByRole('radio', { name: 'Everywhere' })).toBeChecked();
			await expect.element(page.getByRole('combobox', { name: 'Area' })).not.toBeInTheDocument();

			await page.getByRole('radio', { name: 'Ohio' }).click();
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings in Ohio' }))
				.toBeVisible();
			await page.getByRole('radio', { name: 'Reno' }).click();
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings in Reno' }))
				.toBeVisible();
			await expect
				.element(page.getByRole('list', { name: 'Doubles rankings in Reno' }))
				.toBeVisible();
			expect(asked).toEqual([
				{ region: '', city: '' },
				{ region: 'Ohio', city: '' },
				{ region: 'Ohio', city: 'Reno' }
			]);
			expect(onpick).toHaveBeenLastCalledWith('doubles', 'city');
		});

		it('is a select when the names are long, and picks the area', async () => {
			const { asked, fetch } = recording();
			const onpick = vi.fn();
			await show(fetch, { place: { region: 'Quenmarch County', city: 'Brindlequay' }, onpick });
			const select = page.getByRole('combobox', { name: 'Area' });
			await expect.element(select).toBeVisible();
			expect(
				select
					.getByRole('option')
					.elements()
					.map((option) => option.textContent?.trim())
			).toEqual(['Everywhere', 'Quenmarch County', 'Brindlequay']);
			await expect.element(page.getByRole('group', { name: 'Area' })).not.toBeInTheDocument();
			// Named "Area" as the Format legend is, not in spaced capitals a screen reader may spell.
			const label = (select.element() as HTMLSelectElement).labels![0];
			expect(label.textContent?.trim()).toBe('Area');
			expect(getComputedStyle(label).textTransform).toBe('none');
			await userEvent.selectOptions(select, 'Brindlequay');
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings in Brindlequay' }))
				.toBeVisible();
			expect(asked.at(-1)).toEqual({ region: 'Quenmarch County', city: 'Brindlequay' });
			expect(onpick).toHaveBeenLastCalledWith('doubles', 'city');
		});

		it('offers no city without a city, and nothing without a region', async () => {
			await show(recording().fetch, { place: { region: 'North Fen', city: '' } });
			await expect.element(page.getByRole('group', { name: 'Area' })).toBeVisible();
			expect(pills()).toEqual(['Everywhere', 'North Fen']);
		});

		it('leaves the picker out with no region, even with a city, and asks only everywhere', async () => {
			const { asked, fetch } = recording();
			await show(fetch, { place: { region: '', city: 'Zorvale' } });
			await expect.element(rows().nth(1)).toBeVisible();
			expect(page.getByTestId('area-picker').elements()).toHaveLength(0);
			expect(asked).toEqual([{ region: '', city: '' }]);
		});

		it('opens on the area in the address, sending the place exactly as the backend gave it', async () => {
			const { asked, fetch } = recording();
			await show(fetch, { area: 'city', place: { region: 'Ohio ', city: ' Reno' } });
			await expect.element(page.getByRole('radio', { name: 'Reno' })).toBeChecked();
			expect(asked).toEqual([{ region: 'Ohio ', city: ' Reno' }]);
		});

		it('reads an address choice the player cannot use as everywhere, and says so', async () => {
			const { asked, fetch } = recording();
			const onpick = vi.fn();
			await show(fetch, { area: 'city', place: { region: 'Ohio', city: '' }, onpick });
			await expect.element(page.getByRole('radio', { name: 'Everywhere' })).toBeChecked();
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings' }))
				.toBeVisible();
			expect(asked).toEqual([{ region: '', city: '' }]);
			expect(onpick).toHaveBeenLastCalledWith('doubles', 'everywhere');
		});

		it('waits for the place before it loads, so an address area is never lost', async () => {
			const { asked, fetch } = recording();
			const place = deferred<{ region: string; city: string }>();
			const feed = new RankingFeed(fetch);
			await render(RankingsPage, {
				feed,
				format: 'doubles',
				area: 'region',
				readPlace: () => place.promise
			});
			await expect
				.element(page.getByRole('status').getByText('Loading rankings…'))
				.toBeInTheDocument();
			expect(asked).toEqual([]);
			place.resolve({ region: 'Ohio', city: 'Reno' });
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings in Ohio' }))
				.toBeVisible();
			expect(asked).toEqual([{ region: 'Ohio', city: '' }]);
		});

		it.each([
			['network', "You're offline.", 'Rankings need a connection. Check it, then try again.'],
			['server', "Rankings didn't load.", 'Something went wrong on our side.']
		] as const)(
			'keeps the address area when the place cannot be read (%s), and Try again reads it again',
			async (kind, title, text) => {
				const { asked, fetch } = recording();
				const onpick = vi.fn();
				let reads = 0;
				const feed = new RankingFeed(fetch);
				await render(RankingsPage, {
					feed,
					format: 'singles',
					area: 'city',
					onpick,
					readPlace: async () => {
						reads++;
						if (reads === 1) throw failure(kind);
						return { region: 'Ohio', city: 'Reno' };
					}
				});
				await expect.element(page.getByText(title)).toBeVisible();
				await expect.element(page.getByText(text, { exact: false })).toBeVisible();
				// Not read as no place: no list everywhere, and the address keeps its area.
				expect(asked).toEqual([]);
				expect(onpick).not.toHaveBeenCalled();
				expect(page.getByTestId('area-picker').elements()).toHaveLength(0);

				const again = page.getByRole('button', { name: 'Try again' });
				(again.element() as HTMLElement).focus();
				await userEvent.keyboard('{Enter}');
				await expect.element(page.getByRole('radio', { name: 'Reno' })).toBeChecked();
				await expect
					.element(page.getByRole('heading', { level: 2, name: 'Singles rankings in Reno' }))
					.toBeVisible();
				expect(reads).toBe(2);
				expect(asked).toEqual([{ region: 'Ohio', city: 'Reno' }]);
				expect(onpick).toHaveBeenCalledTimes(1);
				expect(onpick).toHaveBeenLastCalledWith('singles', 'city');
				expect(document.activeElement?.tagName).toBe('SECTION');
			}
		);

		it('titles a failed place read with the picked format', async () => {
			await render(RankingsPage, {
				feed: new RankingFeed(recording().fetch),
				format: 'singles',
				area: 'city',
				readPlace: async () => {
					throw failure('network');
				}
			});
			await expect.element(page.getByText("You're offline.")).toBeVisible();
			await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Singles rankings' }))
				.toBeVisible();
		});

		it('says an area with too few players, and goes back to everywhere by keyboard', async () => {
			const { asked, fetch } = recording(true);
			await show(fetch, { area: 'city', place: { region: 'Ohio', city: 'Reno' } });
			await expect
				.element(page.getByRole('status').getByText('Too few players in this area to rank them.'))
				.toBeVisible();
			await expect
				.element(page.getByRole('heading', { level: 2, name: 'Doubles rankings in Reno' }))
				.toBeVisible();
			await expect.element(page.getByTestId('demonstration-notice')).not.toBeInTheDocument();
			const back = page.getByRole('button', { name: 'Show everywhere' });
			(back.element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect.element(rows().nth(1)).toBeVisible();
			await expect.element(page.getByRole('radio', { name: 'Everywhere' })).toBeChecked();
			expect(asked.at(-1)).toEqual({ region: '', city: '' });
			expect(document.activeElement?.tagName).toBe('SECTION');
		});

		it('says no one is ranked yet in the area', async () => {
			await show(async () => rankingPage([]), {
				format: 'singles',
				area: 'region',
				place: { region: 'Ohio', city: 'Reno' }
			});
			await expect
				.element(page.getByRole('status').getByText('No one is ranked in Singles in Ohio yet.'))
				.toBeVisible();
		});

		it.each([2, 3] as const)(
			'keeps %i pills inside the 320px page column at the most characters the budget allows',
			async (count) => {
				await page.viewport(320, 640);
				try {
					// Ordinary mixed-case names, cut to the budget, "Everywhere" counted.
					const rest = AREA_BUDGET[count] - 'Everywhere'.length;
					const place =
						count === 2
							? { region: 'Thornby Marshfield'.slice(0, rest).trimEnd(), city: '' }
							: {
									region: 'Reedmarsh'.slice(0, Math.ceil(rest / 2)),
									city: 'Brookfield'.slice(0, Math.floor(rest / 2))
								};
					const { screen } = await show(recording().fetch, { place });
					const root = screen.container as HTMLElement;
					root.style.boxSizing = 'border-box';
					root.style.width = '320px';
					root.style.paddingInline = '20px';
					const group = page.getByRole('group', { name: 'Area' });
					await expect.element(group).toBeVisible();
					const track = group.element().querySelector('[role="radiogroup"]') as HTMLElement;
					expect(track.querySelectorAll('[role="radio"]')).toHaveLength(count);
					expect(track.getBoundingClientRect().right).toBeLessThanOrEqual(
						root.getBoundingClientRect().right - 20
					);
					// One character more is a select.
					expect(areaControl({ ...place, region: `${place.region}e` }).kind).toBe('select');
				} finally {
					await page.viewport(1280, 800);
				}
			}
		);

		describe.each([
			// At the budget: three pills and two (the budget's edges are tested below).
			['segmented', { region: 'Fen', city: 'Brook' }],
			['segmented', { region: 'Ashby Thorn', city: '' }],
			['select', { region: 'Quenmarch County', city: 'Brindlequay' }]
		] as const)('at 320px as a %s for %o', (kind, place) => {
			// The page column at 320px: the phone width less the 20px gutter the app shell gives it there.
			// The player's smallest area: their city, else their region.
			const smallest: AreaChoice = place.city ? 'city' : 'region';
			const name = place.city || place.region;

			async function narrow(fetch: RankingFetcher, area: AreaChoice) {
				await page.viewport(320, 640);
				const { screen } = await show(fetch, { area, place });
				const root = screen.container as HTMLElement;
				root.style.boxSizing = 'border-box';
				root.style.width = '320px';
				root.style.paddingInline = '20px';
				return root;
			}

			function fits(root: HTMLElement) {
				expect(root.scrollWidth).toBeLessThanOrEqual(320);
				expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
					document.documentElement.clientWidth
				);
				const picker = page.getByTestId('area-picker').element();
				// Inside the page column, not only the screen: the gutter stays clear.
				const column = root.getBoundingClientRect().right - 20;
				expect(picker.getBoundingClientRect().right).toBeLessThanOrEqual(column);
				const control = picker.querySelector('[role="radiogroup"], select') as HTMLElement;
				expect(control.getBoundingClientRect().right).toBeLessThanOrEqual(column);
				if (kind === 'segmented') {
					// The most characters the budget lets through, on one line.
					const radios = [...picker.querySelectorAll('[role="radio"]')].map((radio) =>
						radio.getBoundingClientRect()
					);
					expect(radios).toHaveLength(place.city ? 3 : 2);
					expect(new Set(radios.map((box) => Math.round(box.top))).size).toBe(1);
					const group = picker.querySelector('[role="radiogroup"]') as HTMLElement;
					expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
				} else {
					expect(page.getByRole('combobox', { name: 'Area' }).element()).toBeVisible();
				}
			}

			afterEach(() => page.viewport(1280, 800));

			it('fits with the list', async () => {
				const root = await narrow(recording().fetch, 'region');
				await expect.element(rows().nth(1)).toBeVisible();
				fits(root);
			});

			it('fits too small to rank', async () => {
				const root = await narrow(recording(true).fetch, smallest);
				await expect
					.element(page.getByText('Too few players in this area to rank them.'))
					.toBeVisible();
				fits(root);
			});

			it('fits with no one ranked yet', async () => {
				const root = await narrow(async () => rankingPage([]), smallest);
				await expect
					.element(page.getByText(`No one is ranked in Doubles in ${name} yet.`))
					.toBeVisible();
				fits(root);
			});

			it('fits while loading and after a failure', async () => {
				const slow = deferred<ReturnType<typeof rankingPage>>();
				const root = await narrow(() => slow.promise, smallest);
				await expect
					.element(page.getByRole('status').getByText('Loading rankings…'))
					.toBeInTheDocument();
				fits(root);
				slow.reject(failure());
				await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
				fits(root);
			});
		});
	});
});
