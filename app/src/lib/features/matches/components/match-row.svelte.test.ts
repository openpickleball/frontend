import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { matchCache } from '../cache.svelte.js';
import { rowLabel } from '../format.js';
import { BEA, TAMSIN, bea, sampleMatch, tamsin, team, viewerMatch } from '../testing.js';
import MatchRow from './match-row.svelte';

const sent = (delta: number) => ({ delta, provisional: false, demonstration: true });

beforeEach(() => {
	matchCache.reset();
	matchCache.setOwnerSource(() => TAMSIN);
});
afterEach(() => matchCache.reset());

/** The row's tags, as drawn, with the tone of each. */
function tags(): string[] {
	const badges = page.getByTestId('match-tags').element().querySelectorAll('[data-slot="badge"]');
	return [...badges].map(
		(badge) => `${badge.textContent?.trim()}:${badge.getAttribute('data-tone')}`
	);
}

async function renderRow(match: Match) {
	await render(MatchRow, { match, you: TAMSIN });
	await expect.element(page.getByTestId('match-row')).toBeVisible();
}

describe('MatchRow', () => {
	it('is one link to the match page, named by the sentence, with a hidden chevron', async () => {
		const match = viewerMatch({ b: true });
		await renderRow(match);

		const link = page.getByRole('link', { name: rowLabel(match, TAMSIN), exact: true });
		await expect.element(link).toHaveAttribute('href', `/matches/${match.code}`);
		const icons = link.element().querySelectorAll('svg');
		expect(icons).toHaveLength(1);
		expect(icons[0].getAttribute('aria-hidden')).toBe('true');
		expect(icons[0].getAttribute('data-testid')).toBe('row-chevron');
	});

	it('shows the format and date, then the score with Won or Lost from her side', async () => {
		await renderRow(viewerMatch({ b: true }));
		const row = page.getByTestId('match-row');
		await expect.element(row.getByText('Doubles · Sat 14 Nov', { exact: true })).toBeVisible();
		await expect.element(row.getByTestId('row-score')).toHaveTextContent('11-7, 9-11, 11-4');
		await expect.element(row.getByTestId('row-result')).toHaveTextContent('Won');
	});

	it('reads the score and Lost from her side when she is on team B', async () => {
		await render(MatchRow, { match: sampleMatch({ viewerSide: 'b' }), you: BEA });
		await expect.element(page.getByTestId('row-score')).toHaveTextContent('7-11, 11-9, 4-11');
		await expect.element(page.getByTestId('row-result')).toHaveTextContent('Lost');
	});

	it('names the partner and the opponents in doubles', async () => {
		await renderRow(viewerMatch({ b: true }));
		await expect
			.element(page.getByTestId('row-players'))
			.toHaveTextContent('With Oren Quill vs Bea Marlowe & Kit Ashdown');
	});

	it('names the opponent in singles', async () => {
		await renderRow(
			viewerMatch(
				{ b: true },
				{ format: 'singles', teamA: team('a', tamsin), teamB: team('b', bea) }
			)
		);
		await expect.element(page.getByTestId('row-players')).toHaveTextContent('Vs Bea Marlowe');
		await expect.element(page.getByText('Singles · Sat 14 Nov', { exact: true })).toBeVisible();
	});

	it('tags a held match for a member who did not play, in the name too', async () => {
		const match = sampleMatch({ status: 'confirmed' });
		await render(MatchRow, { match, you: TAMSIN, hold: { vouched: false } });
		await expect.element(page.getByRole('link', { name: /Needs your vouch\.$/ })).toBeVisible();
		expect(tags()).toEqual(['Needs your vouch:action']);
	});

	it.each(['Deleted player', 'Inactive player'])('shows "%s" as the API sent it', async (name) => {
		const hidden = { code: null, displayName: name };
		await renderRow(viewerMatch({ b: true }, { teamB: team('b', hidden) }));
		await expect
			.element(page.getByTestId('row-players'))
			.toHaveTextContent(`With Oren Quill vs ${name}`);
	});
});

describe('MatchRow for someone who did not play', () => {
	it('names both teams, shows no Won or Lost and asks for nothing', async () => {
		await renderRow(sampleMatch());
		await expect
			.element(page.getByTestId('row-players'))
			.toHaveTextContent('Tamsin Vale & Oren Quill vs Bea Marlowe & Kit Ashdown');
		await expect.element(page.getByTestId('row-result')).not.toBeInTheDocument();
		expect(tags()).toEqual(['Pending:pending']);
	});
});

describe('MatchRow tag', () => {
	it('asks for a confirmation on a pending match that needs her', async () => {
		const match = viewerMatch({ b: true });
		await renderRow(match);
		expect(tags()).toEqual(['Needs your confirmation:action']);
		// The spoken sentence ends with the same tag.
		expect(rowLabel(match, TAMSIN)).toMatch(/ Needs your confirmation\. Not rated\.$/);
	});

	it('says Waiting for the other team once her team has confirmed', async () => {
		await renderRow(viewerMatch({ a: true, decision: 'confirm' }));
		expect(tags()).toEqual(['Waiting for the other team:waiting']);
	});

	it('asks for a confirmation on a confirmed report her team has not confirmed', async () => {
		const match = viewerMatch({ b: true }, { status: 'confirmed', viewerState: 'needs-you' });
		await renderRow(match);
		expect(tags()).toEqual(['Needs your confirmation:action']);
		expect(rowLabel(match, TAMSIN)).toMatch(/ Needs your confirmation\.$/);
	});

	it('shows only Needs your vouch on a held match that needs her', async () => {
		const match = viewerMatch(
			{ a: true, b: true },
			{ status: 'confirmed', viewerState: 'needs-you' }
		);
		await renderRow(match);
		expect(tags()).toEqual(['Needs your vouch:action']);
		await expect.element(page.getByRole('link', { name: rowLabel(match, TAMSIN) })).toBeVisible();
	});

	it('shows only On hold once her team has vouched', async () => {
		await renderRow(viewerMatch({}, { status: 'confirmed', viewerState: 'on-hold' }));
		expect(tags()).toEqual(['On hold:held']);
	});

	it('shows Disputed, Confirmed and Voided on their own', async () => {
		for (const status of ['disputed', 'confirmed', 'voided'] as const) {
			const { unmount } = await render(MatchRow, {
				match: viewerMatch({}, { status }),
				you: TAMSIN
			});
			const label = status[0].toUpperCase() + status.slice(1);
			expect(tags()).toEqual([`${label}:${status}`]);
			unmount();
		}
	});

	it('reads the tag from viewer_state, not the holds list', async () => {
		const match = viewerMatch({}, { status: 'confirmed' });
		matchCache.rememberHolds([{ match, vouched: false }]);
		await renderRow(match);
		expect(tags()).toEqual(['Confirmed:confirmed']);
	});

	it('shows the status to someone who did not play', async () => {
		await renderRow(sampleMatch({ status: 'disputed', viewerSide: null, viewerState: null }));
		expect(tags()).toEqual(['Disputed:disputed']);
	});

	it('draws an action tag in the warning color', async () => {
		await renderRow(viewerMatch({ b: true }));
		const badges = page.getByTestId('match-tags').element().querySelectorAll('[data-slot="badge"]');
		expect(badges).toHaveLength(1);
		expect(badges[0].className).toContain('text-warning');
	});

	it('draws a status tag in its status color, not the warning color', async () => {
		await renderRow(viewerMatch({}, { status: 'confirmed' }));
		const badge = page.getByTestId('match-tags').element().querySelector('[data-slot="badge"]');
		expect(badge?.className).toContain('text-confirmed');
		expect(badge?.className).not.toContain('text-warning');
	});
});

describe('MatchRow event and rating change', () => {
	const event = { code: 'E-TEST-0001', name: 'Autumn Ladder', organizer: 'O-TEST-0001' };

	it('leads with the players and puts the format and date under them', async () => {
		await renderRow(viewerMatch({ b: true }));
		const row = page.getByTestId('match-row');
		await expect
			.element(row.getByTestId('row-players'))
			.toHaveTextContent('With Oren Quill vs Bea Marlowe & Kit Ashdown');
		await expect.element(row.getByText('Doubles · Sat 14 Nov', { exact: true })).toBeVisible();
	});

	it('shows no event line and no rating line without them', async () => {
		await renderRow(viewerMatch({}, { status: 'confirmed' }));
		await expect.element(page.getByTestId('row-event')).not.toBeInTheDocument();
		await expect.element(page.getByTestId('row-rating')).not.toBeInTheDocument();
	});

	it('names the event with a map pin', async () => {
		await renderRow(viewerMatch({ b: true }, { event }));
		await expect.element(page.getByTestId('row-event')).toHaveTextContent('Autumn Ladder');
		expect(page.getByTestId('row-event').element().querySelector('svg')).not.toBeNull();
	});

	it('shows the rating change as sent, with a true minus sign for a loss', async () => {
		const first = await render(MatchRow, {
			match: viewerMatch(
				{},
				{
					status: 'confirmed',
					ratingChange: { delta: 0.04, provisional: false, demonstration: true }
				}
			),
			you: TAMSIN
		});
		await expect.element(page.getByTestId('row-rating')).toHaveTextContent('Rating +0.04');
		await expect.element(page.getByTestId('row-rating')).toHaveClass(/text-success/);
		await first.unmount();
		await render(MatchRow, {
			match: viewerMatch(
				{},
				{
					status: 'confirmed',
					ratingChange: { delta: -0.03, provisional: false, demonstration: true }
				}
			),
			you: TAMSIN
		});
		await expect.element(page.getByTestId('row-rating')).toHaveTextContent('Rating \u22120.03');
		await expect.element(page.getByTestId('row-rating')).toHaveClass(/text-danger/);
	});

	for (const [label, overrides, words] of [
		['a change of 0', { status: 'confirmed', ratingChange: sent(0) }, 'No rating change'],
		[
			'a change under 0.01',
			{ status: 'confirmed', ratingChange: sent(0.004) },
			'Rating change under 0.01'
		],
		[
			'a confirmed match with none',
			{ status: 'confirmed', ratingChange: null },
			'Rating change not available'
		],
		['a pending match', { ratingChange: null }, 'Not rated'],
		['a disputed match', { status: 'disputed', ratingChange: null }, 'Not rated'],
		['a voided match', { status: 'voided', ratingChange: null }, 'Not rated']
	] as const) {
		it(`says "${words}" on ${label}, with no color, and in the link's name`, async () => {
			await renderRow(viewerMatch({}, overrides));
			const line = page.getByTestId('row-rating');
			await expect.element(line).toHaveTextContent(words);
			await expect.element(line).not.toHaveClass(/text-(success|danger)/);
			await expect
				.element(page.getByRole('link', { name: new RegExp(`\\. ${words}\\.$`) }))
				.toBeVisible();
		});
	}

	it('says nothing when the change was not sent, or the viewer did not play', async () => {
		const first = await render(MatchRow, {
			match: viewerMatch({}, { status: 'confirmed' }),
			you: TAMSIN
		});
		await expect.element(page.getByTestId('match-row')).toBeVisible();
		await expect.element(page.getByTestId('row-rating')).not.toBeInTheDocument();
		await first.unmount();
		await renderRow(sampleMatch({ status: 'disputed', ratingChange: null }));
		await expect.element(page.getByTestId('row-rating')).not.toBeInTheDocument();
	});

	it('puts the longer words under a long Event name at 320px', async () => {
		await page.viewport(320, 740);
		const name = 'Northfenwickshire and Oxley Meadows Autumn Doubles Ladder';
		const event = { code: 'E-TEST-0001', name, organizer: 'O-TEST-0001' };
		await renderRow(viewerMatch({}, { status: 'confirmed', event, ratingChange: null }));
		const above = page.getByTestId('row-event').element().getBoundingClientRect();
		const rating = page.getByTestId('row-rating').element().getBoundingClientRect();
		expect(rating.top).toBeGreaterThanOrEqual(above.bottom);
		expect(rating.right).toBeLessThanOrEqual(320);
	});
});

describe('MatchRow on a match an app sent', () => {
	const row = () => page.getByTestId('row-app');

	it('says which app sent it, with no map pin and no organizer', async () => {
		await renderRow(viewerMatch({ b: true }, { sentByApp: { name: 'Marigold Match Desk' } }));
		await expect.element(row()).toHaveTextContent('Sent by Marigold Match Desk');
		expect(row().element().querySelector('svg')).toBeNull();
		await expect.element(page.getByTestId('row-event')).not.toBeInTheDocument();
		expect(page.getByTestId('match-row').element().textContent).not.toMatch(/organized/i);
	});

	it('says Sent by an app when the name is empty or blank', async () => {
		for (const name of ['', '   ']) {
			const screen = await render(MatchRow, {
				match: viewerMatch({ b: true }, { sentByApp: { name } }),
				you: TAMSIN
			});
			await expect.element(row()).toHaveTextContent('Sent by an app');
			await screen.unmount();
		}
	});

	it('shows the name as text, never as markup', async () => {
		const name = '<b>Marigold</b>';
		await renderRow(viewerMatch({ b: true }, { sentByApp: { name } }));
		await expect.element(row()).toHaveTextContent(`Sent by ${name}`);
		expect(row().element().querySelector('b')).toBeNull();
	});

	it('says nothing of an app on a match with none', async () => {
		await renderRow(viewerMatch({ b: true }));
		await expect.element(row()).not.toBeInTheDocument();
	});
});
