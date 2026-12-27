import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import CommunityStats from './community-stats.svelte';
import { myCode } from './my-code.svelte.js';
import type { MySettings, Visibility } from './types.js';
import VisibilitySettings from './visibility-settings.svelte';

// How community stats work, and what the settings say about them (frontend#795, backend ADR
// 0153). Made-up player.

function settings(nameLocked: boolean, change: Partial<MySettings['privacy']> = {}): MySettings {
	const value: Visibility = nameLocked ? 'private' : 'signed_in';
	return {
		displayName: nameLocked ? 'Fern M.' : 'Fern Mock',
		nameLocked,
		pictureRelevant: false,
		privacy: {
			stats: value,
			home_club: value,
			city_region: value,
			gender_division: value,
			age_group: value,
			search: value,
			ranking: value,
			area_ranking: value,
			picture: value,
			name: nameLocked ? 'first_last_initial' : 'full',
			...change
		}
	};
}

function renderSettings(start: MySettings, focusId = '') {
	return render(VisibilitySettings, {
		focusId,
		deps: {
			fetchMySettings: async () => structuredClone(start),
			updateMySettings: async (change) => ({
				...start,
				privacy: { ...start.privacy, ...change.privacy }
			})
		}
	});
}

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

afterEach(async () => {
	await cleanup();
	myCode.reset();
	await page.viewport(1024, 768);
});

describe('How community stats work', () => {
	it('says first which charts count players today, and which comes later', async () => {
		const screen = await render(CommunityStats);
		await expect
			.element(screen.getByText(/^Three charts count/))
			.toHaveTextContent(
				"Three charts count OPEN's players today: how ratings are spread, ratings by age and ratings by gender. A chart by state will come later. This page says how all of them work, so you can choose now."
			);
		// It comes before everything else on the page.
		expect(screen.container.querySelector('p')?.textContent).toContain('Three charts count');
	});

	it('says what the Community page shows today, and links to it', async () => {
		const screen = await render(CommunityStats);
		const today = screen.getByTestId('community-today');
		await expect
			.element(today)
			.toHaveTextContent(
				"The Community page shows how ratings are spread, how they vary by age and gender, how many matches are played in OPEN, and how OPEN's predictions turned out in a published test and in OPEN's own matches. Only the charts of ratings count players."
			);
		await expect
			.element(today.getByRole('link', { name: 'Community page' }))
			.toHaveAttribute('href', '/insights/community');
	});

	it('says which matches the totals include, and how a small number shows', async () => {
		const screen = await render(CommunityStats);
		const totals = screen.getByRole('region', { name: "What you can't opt out of" });
		for (const words of [
			"include every confirmed match that isn't disputed or on hold as a possible repeat, whoever played it.",
			'The Community page shows them rounded down, and says "fewer than 10" for a small number.',
			"The charts of predictions in OPEN's matches also count matches whoever played them. They show a percentage only for a group of 20 matches or more."
		]) {
			await expect.element(totals.getByText(words, { exact: false })).toBeVisible();
		}
	});

	it('says who is counted, how to opt out, and when it takes effect', async () => {
		const screen = await render(CommunityStats);
		const who = screen.getByRole('region', { name: 'Who is counted' });
		await expect.element(who.getByText('You are 18 or older.', { exact: false })).toBeVisible();
		await expect.element(who.getByText('You appear in rankings.', { exact: false })).toBeVisible();
		await expect.element(who.getByText('Your rating has settled.', { exact: false })).toBeVisible();
		await expect
			.element(who.getByText('Players under 18 are never counted', { exact: false }))
			.toBeVisible();
		await expect.element(screen.getByRole('region', { name: 'How to opt out' })).toBeVisible();
		const when = screen.getByRole('region', { name: 'When it takes effect' });
		await expect
			.element(
				when.getByText("A change takes effect at each chart's next update, not right away.", {
					exact: false
				})
			)
			.toBeVisible();
		await expect.element(when.getByText('once a week', { exact: false })).toBeVisible();
		await expect
			.element(
				when.getByText(
					'Charts by age and by gender: updated once a month. A chart by state will be too.',
					{ exact: true }
				)
			)
			.toBeVisible();
	});

	it('says what the charts by age and by gender do today, and "will" only by state', async () => {
		const screen = await render(CommunityStats);
		const who = screen.getByRole('region', { name: 'Who is counted' });
		for (const words of [
			'The chart by age uses your age on January 1, so it first counts you the year after you turn 18.',
			'A chart by age or gender counts you only while other signed-in players can see that detail about you. A chart by state will work the same way.'
		]) {
			await expect.element(who.getByText(words, { exact: false })).toBeVisible();
		}
	});

	it('gives the minimum for a range of ratings and for a group', async () => {
		const screen = await render(CommunityStats);
		const groups = screen.getByRole('region', { name: 'How small groups are protected' });
		await expect
			.element(
				groups.getByText('A range of ratings shows only with at least 10 players.', {
					exact: false
				})
			)
			.toBeVisible();
		await expect
			.element(
				groups.getByText(
					'A group by age or gender shows only with at least 20, and a group by state will need at least 20 too.',
					{ exact: false }
				)
			)
			.toBeVisible();
	});

	it('links each way out to a switch the page has, by the name the switch has there', async () => {
		const explainer = await render(CommunityStats);
		const links = [
			...explainer.getByRole('region', { name: 'How to opt out' }).element().querySelectorAll('a')
		].map((link) => ({
			href: link.getAttribute('href') ?? '',
			name: link.querySelector('[data-slot="item-title"]')?.textContent?.trim() ?? ''
		}));
		expect(links.map((link) => link.name)).toEqual([
			'Appear in rankings',
			'Age',
			'Gender',
			'City and region',
			'Appear in rankings for my area'
		]);
		await cleanup();

		const screen = await renderSettings(settings(false));
		for (const { href, name } of links) {
			const [path, id] = href.split('#');
			expect(path).toBe('/profile/privacy');
			await expect
				.element(screen.getByRole('switch', { name, exact: true }))
				.toHaveAttribute('id', id);
		}
	});
});

describe('Profile visibility and community stats', () => {
	it('says for an adult what each setting does, and links to the page', async () => {
		const screen = await renderSettings(settings(false));
		for (const [name, note] of [
			['City and region', 'While this is hidden, the community chart by state will leave you out.'],
			[
				'Gender',
				'While this is hidden, the community chart by gender leaves you out, from its next update.'
			],
			[
				'Age',
				'While this is hidden, the community chart by age leaves you out, from its next update.'
			],
			[
				'Appear in rankings',
				'While this is off, every community chart about players leaves you out, from its next update.'
			],
			[
				'Appear in rankings for my area',
				'While this is off, the community chart by state will leave you out.'
			]
		]) {
			await expect
				.element(screen.getByRole('switch', { name, exact: true }))
				.toHaveAccessibleDescription(expect.stringContaining(note));
		}
		await expect
			.element(
				screen
					.getByTestId('community-stats-intro')
					.getByText(
						'Some of these settings also decide whether community stats count you. Those are charts about OPEN as a whole. Three count players so far: how ratings are spread, ratings by age and ratings by gender.',
						{
							exact: false
						}
					)
			)
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'How community stats work' }))
			.toHaveAttribute('href', '/community-stats');
	});

	it('tells a player aged 13 to 17 that nobody under 18 is counted, and nothing per setting', async () => {
		// City and region and the rankings were on, so their switches are not locked.
		const screen = await renderSettings(
			settings(true, { city_region: 'signed_in', ranking: 'signed_in', area_ranking: 'signed_in' })
		);
		await expect
			.element(
				screen
					.getByTestId('community-stats-intro')
					.getByText(
						'Community stats are charts about OPEN as a whole. Charts about players never count anyone under 18.',
						{ exact: false }
					)
			)
			.toBeVisible();
		expect(screen.container.textContent).not.toMatch(/leaves? you out/);
	});
});

describe('a link to one switch', () => {
	it('focuses the switch once the settings show', async () => {
		await page.viewport(375, 640);
		const screen = await renderSettings(settings(false), 'privacy-area_ranking');
		const area = screen.getByRole('switch', { name: 'Appear in rankings for my area' });
		await expect.element(area).toHaveFocus();
		await expect.element(area).toBeInViewport();
	});

	it('focuses the row when the switch is disabled', async () => {
		const screen = await renderSettings(
			settings(false, { ranking: 'private' }),
			'privacy-area_ranking'
		);
		const area = screen.getByRole('switch', { name: 'Appear in rankings for my area' });
		await expect.element(area).toBeDisabled();
		await expect.poll(() => document.activeElement).toBe(area.element().closest('li'));
	});

	it('leaves the focus alone after a switch changes', async () => {
		const screen = await renderSettings(settings(false), 'privacy-age_group');
		await expect.element(screen.getByRole('switch', { name: 'Age', exact: true })).toHaveFocus();
		const stats = screen.getByRole('switch', { name: 'Stats' });
		await stats.click();
		await expect.element(stats).not.toBeChecked();
		await expect.element(stats).toHaveFocus();
	});

	it('moves nothing without an id, or with one that names no switch', async () => {
		for (const focusId of ['', 'nothing-here']) {
			const screen = await renderSettings(settings(false), focusId);
			await expect.element(screen.getByRole('switch', { name: 'Stats' })).toBeVisible();
			expect(document.activeElement).toBe(document.body);
			await cleanup();
		}
	});
});
