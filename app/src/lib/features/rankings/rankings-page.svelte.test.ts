import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { ALPHABET, buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { ProfileStore, myCode, type MyProfile } from '#lib/features/players/index.js';
import type { RankingArea, RankingEntry, RankingPage } from './rankings.js';
import RankingsPage from './rankings-page.svelte';
import { RankingsView } from './rankings-view.svelte.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

function entry(rank: number, random: string, name: string, provisional = false): RankingEntry {
	return {
		rank,
		code: buildCode('player', random) as PlayerCode,
		name,
		rating: 4.5 - rank / 10,
		reliability: 80,
		provisional
	};
}

const ENTRIES = [
	entry(1, '9HJD3XK', 'Maple Ridge'),
	entry(2, '7QK2H9W', 'Juniper Vale', true),
	entry(2, '3NBZ6YH', 'Sage Holloway')
];

const result = (more: Partial<RankingPage> = {}): RankingPage => ({
	entries: ENTRIES,
	received: ENTRIES.length,
	hasMore: false,
	areaTooSmall: false,
	asOf: '2026-12-03',
	...more
});

const PROFILE: MyProfile = {
	displayName: 'Tamsin Vale',
	nameLocked: false,
	legalName: '',
	birthMonth: 4,
	birthYear: 1988,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch'
};

function pageWith(
	place: { city: string; region: string },
	answer: (offset: number) => Promise<RankingPage>
) {
	const asked: { format: string; area: RankingArea; offset: number }[] = [];
	const view = new RankingsView(async (format, area, offset) => {
		asked.push({ format, area, offset });
		return answer(offset);
	});
	const profile = new ProfileStore({
		fetchMyProfile: async () => ({ ...PROFILE, ...place }),
		account: () => 'player@example.com'
	});
	return { view, profile, asked };
}

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	myCode.reset();
});

describe('RankingsPage (frontend#449)', () => {
	it('says the rankings are demonstration ones, and lists the players in the order sent', async () => {
		const { view, profile } = pageWith(PROFILE, async () => result());
		await render(RankingsPage, { view, profile });
		await expect.element(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible();
		await expect.element(page.getByText('Demonstration rankings')).toBeVisible();
		await expect
			.element(page.getByText('These rankings use demonstration numbers', { exact: false }))
			.toBeVisible();
		await expect.element(page.getByRole('heading', { level: 2, name: 'Doubles' })).toBeVisible();
		await expect.element(page.getByText('Demonstration', { exact: true })).toBeVisible();
		await expect.element(page.getByText('Ratings as of 3 December 2026.')).toBeVisible();
		const rows = page.getByTestId('ranking').getByRole('listitem');
		expect(rows.elements().map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
			'1 Maple Ridge Reliability: 80 out of 100 4.40',
			'2 Juniper Vale Reliability: 80 out of 100 · May still change 4.30',
			'2 Sage Holloway Reliability: 80 out of 100 4.30'
		]);
		await expect
			.element(page.getByRole('link', { name: /Maple Ridge/ }))
			.toHaveAttribute('href', expect.stringContaining('/players/'));
	});

	it('says how to leave rankings, and links to the privacy settings', async () => {
		const { view, profile } = pageWith(PROFILE, async () => result());
		await render(RankingsPage, { view, profile });
		await expect
			.element(page.getByRole('link', { name: 'Privacy settings' }))
			.toHaveAttribute('href', '/profile/privacy');
		const about = page.getByRole('region', { name: 'About rankings' });
		await expect.element(about).toBeVisible();
		expect(about.element().textContent).toMatch(
			/doesn't\s+change your rating or hide your matches\./
		);
	});

	it('reads the picked format and area from the backend again', async () => {
		const { view, profile, asked } = pageWith({ city: 'Reno', region: 'Ohio' }, async () =>
			result()
		);
		await render(RankingsPage, { view, profile });
		await expect.element(page.getByRole('radio', { name: 'Reno' })).toBeVisible();
		await page.getByRole('radio', { name: 'Singles' }).click();
		await page.getByRole('radio', { name: 'Reno' }).click();
		await expect
			.poll(() => asked.at(-1))
			.toEqual({
				format: 'singles',
				area: { region: 'Ohio', city: 'Reno' },
				offset: 0
			});
		await page.getByRole('radio', { name: 'Ohio' }).click();
		await expect.poll(() => asked.at(-1)?.area).toEqual({ region: 'Ohio' });
		await page.getByRole('radio', { name: 'Everywhere' }).click();
		await expect.poll(() => asked.at(-1)?.area).toBeNull();
	});

	it('shows Show more while there is more, and adds the next page', async () => {
		const { view, profile } = pageWith(PROFILE, async (offset) => {
			return offset === 0
				? result({ hasMore: true })
				: result({ entries: [entry(4, '2KMDF8T', 'Wren Calloway')], received: 1 });
		});
		await render(RankingsPage, { view, profile });
		await page.getByRole('button', { name: 'Show more' }).click();
		await expect.element(page.getByText('Wren Calloway')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
	});

	it('says the list shows the top players only, after the last page', async () => {
		const many = Array.from({ length: 100 }, (_, i) =>
			entry(i + 1, `4RWN8${ALPHABET[Math.floor(i / 10)]}${ALPHABET[i % 10]}`, `Player ${i + 1}`)
		);
		const { view, profile } = pageWith(PROFILE, async () =>
			result({ entries: many, received: 100 })
		);
		await render(RankingsPage, { view, profile });
		await expect.element(page.getByText('The list shows the top players only.')).toBeVisible();
	});

	it('says an area with too few players lists nobody', async () => {
		const { view, profile } = pageWith(PROFILE, async () =>
			result({ entries: [], received: 0, areaTooSmall: true })
		);
		await render(RankingsPage, { view, profile });
		await expect
			.element(page.getByText('Too few players in this area to list anyone.', { exact: false }))
			.toBeVisible();
	});

	it('says nobody is ranked when the list is empty', async () => {
		const { view, profile } = pageWith(PROFILE, async () => result({ entries: [], received: 0 }));
		await render(RankingsPage, { view, profile });
		await expect.element(page.getByText('Nobody is ranked in this format yet.')).toBeVisible();
	});

	it('offers Try again after a failure, and reads once more', async () => {
		let fail = true;
		const { view, profile } = pageWith(PROFILE, async () => {
			if (fail) throw new Error('down');
			return result();
		});
		await render(RankingsPage, { view, profile });
		await expect
			.element(page.getByText("We can't load the rankings right now.", { exact: false }))
			.toBeVisible();
		fail = false;
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByText('Maple Ridge')).toBeVisible();
	});

	describe('the Area control', () => {
		it('is a segmented control for short names', async () => {
			const { view, profile } = pageWith({ city: 'Reno', region: 'Ohio' }, async () => result());
			await render(RankingsPage, { view, profile });
			const group = page.getByRole('group', { name: 'Area' });
			await expect.element(group).toBeVisible();
			expect(
				group
					.getByRole('radio')
					.elements()
					.map((radio) => radio.textContent?.trim())
			).toEqual(['Everywhere', 'Ohio', 'Reno']);
			await expect.element(page.getByRole('combobox', { name: 'Area' })).not.toBeInTheDocument();
		});

		it('fits a 320px phone on one line', async () => {
			await page.viewport(320, 640);
			// The most characters the budget lets through: "Everywhere" plus 10, in mixed-case letters.
			const { view, profile } = pageWith({ city: 'Brook', region: 'Reeds' }, async () => result());
			const screen = await render(RankingsPage, { view, profile });
			const root = screen.container as HTMLElement;
			root.style.boxSizing = 'border-box';
			root.style.width = '320px';
			root.style.paddingInline = '1rem';
			const group = page
				.getByRole('group', { name: 'Area' })
				.element()
				.querySelector('[role="radiogroup"]') as HTMLElement;
			const pills = [...group.querySelectorAll('[role="radio"]')].map((radio) =>
				radio.getBoundingClientRect()
			);
			expect(pills).toHaveLength(3);
			expect(new Set(pills.map((box) => Math.round(box.top))).size).toBe(1);
			expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
			expect(root.scrollWidth).toBeLessThanOrEqual(320);
		});

		it('is a select when the names are long, and picks the area', async () => {
			const { view, profile, asked } = pageWith(
				{ city: 'Brindlequay', region: 'Quenmarch County' },
				async () => result()
			);
			await render(RankingsPage, { view, profile });
			const select = page.getByRole('combobox', { name: 'Area' });
			await expect.element(select).toBeVisible();
			expect(
				select
					.getByRole('option')
					.elements()
					.map((option) => option.textContent?.trim())
			).toEqual(['Everywhere', 'Quenmarch County', 'Brindlequay']);
			await expect.element(page.getByRole('group', { name: 'Area' })).not.toBeInTheDocument();
			await userEvent.selectOptions(select, 'Brindlequay');
			await expect
				.poll(() => asked.at(-1)?.area)
				.toEqual({
					region: 'Quenmarch County',
					city: 'Brindlequay'
				});
		});

		it('is left out when the player has no region and no city', async () => {
			const { view, profile, asked } = pageWith({ city: '', region: '' }, async () => result());
			await render(RankingsPage, { view, profile });
			await expect.element(page.getByText('Maple Ridge')).toBeVisible();
			await expect.element(page.getByText('Area', { exact: true })).not.toBeInTheDocument();
			expect(asked.every((call) => call.area === null)).toBe(true);
		});
	});
});
