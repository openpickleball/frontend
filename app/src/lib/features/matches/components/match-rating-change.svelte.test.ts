import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { Match, MatchStatus } from '#lib/domain/index.js';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { sampleMatch, viewerMatch } from '../testing.js';
import MatchRatingChange from './match-rating-change.svelte';

// A confirmed match the signed-in player played in, unless `status` says otherwise. Without
// `ratingExplanation`, the match has no such field, as in a row's copy of it.
function show(
	ratingChange: Match['ratingChange'],
	status: MatchStatus = 'confirmed',
	ratingExplanation?: Match['ratingExplanation']
) {
	const overrides: Partial<Match> = {
		...(ratingChange === undefined ? {} : { ratingChange }),
		...(ratingExplanation === undefined ? {} : { ratingExplanation })
	};
	return render(MatchRatingChange, { match: viewerMatch({}, { status, ...overrides }) });
}

const change = (delta: number, demonstration = true) => ({
	delta,
	provisional: false,
	demonstration
});

const GAIN =
	'Your team won 53% of the points. From the ratings before the match, OPEN expected about 46%. ' +
	'You did better than expected, so your rating went up.';
const CANNOT = "We can't explain this change.";
const NONE = "We don't have a rating change to show for this match.";

describe('MatchRatingChange', () => {
	it('shows a gain as sent, in the success color, with the Pilot rating label', async () => {
		await show(change(0.04));
		await expect.element(page.getByRole('region', { name: 'Your rating' })).toBeVisible();
		const line = page.getByTestId('match-rating');
		await expect.element(line).toHaveTextContent('Rating +0.04');
		expect(line.element().className).toContain('text-success');
		await expect
			.element(page.getByRole('button', { name: 'Pilot rating, what this means' }))
			.toBeVisible();
	});

	it('shows a loss with a minus sign in the danger color', async () => {
		await show(change(-0.03));
		const line = page.getByTestId('match-rating');
		await expect.element(line).toHaveTextContent('Rating −0.03');
		expect(line.element().className).toContain('text-danger');
	});

	for (const [sent, words] of [
		[0, 'No rating change'],
		[-0.004, 'Rating change under 0.01']
	] as const) {
		it(`says "${words}" for ${sent}, uncolored, with the Pilot rating label`, async () => {
			await show(change(sent));
			const line = page.getByTestId('match-rating');
			await expect.element(line).toHaveTextContent(words);
			expect(line.element().className).not.toMatch(/text-(success|danger)/);
			await expect
				.element(page.getByRole('button', { name: 'Pilot rating, what this means' }))
				.toBeVisible();
		});
	}

	it('leaves out the Pilot rating label when the backend does not say demonstration', async () => {
		await show(change(0.04, false));
		await expect.element(page.getByTestId('match-rating')).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Pilot rating, what this means' }))
			.not.toBeInTheDocument();
	});

	for (const [status, words] of [
		['confirmed', 'Rating change not available'],
		['pending', 'Not rated'],
		['disputed', 'Not rated'],
		['voided', 'Not rated']
	] as const) {
		it(`says "${words}" on a ${status} match with no change, with no Pilot rating label`, async () => {
			await show(null, status);
			await expect.element(page.getByRole('region', { name: 'Your rating' })).toBeVisible();
			const line = page.getByTestId('match-rating');
			await expect.element(line).toHaveTextContent(words);
			expect(line.element().className).not.toMatch(/text-(success|danger)/);
			await expect.element(page.getByText('Pilot rating')).not.toBeInTheDocument();
		});
	}

	it('draws nothing for someone who did not play in the match', async () => {
		for (const ratingExplanation of [undefined, NONE]) {
			const screen = await render(MatchRatingChange, {
				match: sampleMatch({ status: 'disputed', ratingChange: null, ratingExplanation })
			});
			expect(screen.container.textContent?.trim()).toBe('');
		}
	});

	it('draws nothing when the response did not carry a change', async () => {
		const screen = await show(undefined);
		expect(screen.container.textContent?.trim()).toBe('');
	});

	for (const [what, text] of [
		['why', GAIN],
		["that OPEN can't explain it", CANNOT],
		['a text the app does not know, as sent', '  Odd <b>text</b>\n']
	] as const) {
		it(`says ${what} in a paragraph of its own under the change`, async () => {
			await show(change(0.04), 'confirmed', text);
			await expect.element(page.getByTestId('match-rating-why')).toBeVisible();
			const line = page.getByTestId('match-rating').element();
			expect(line.textContent?.trim()).toBe('Rating +0.04');
			const why = page.getByTestId('match-rating-why').element();
			expect(why.tagName).toBe('P');
			expect(why.textContent).toBe(text);
			expect(why.className).not.toMatch(/text-(success|danger)/);
			expect(line.compareDocumentPosition(why)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
			await expect
				.element(page.getByRole('button', { name: 'Pilot rating, what this means' }))
				.toBeVisible();
		});
	}

	it('shows the text alone when there is no change, with no Pilot rating label', async () => {
		await show(null, 'confirmed', NONE);
		await expect.element(page.getByRole('region', { name: 'Your rating' })).toBeVisible();
		await expect.element(page.getByTestId('match-rating-why')).toHaveTextContent(NONE);
		await expect.element(page.getByTestId('match-rating')).not.toBeInTheDocument();
		await expect.element(page.getByText('Rating change not available')).not.toBeInTheDocument();
		await expect.element(page.getByText('Pilot rating')).not.toBeInTheDocument();
	});

	for (const [status, words] of [
		['confirmed', 'Rating change not available'],
		['pending', 'Not rated'],
		['disputed', 'Not rated'],
		['voided', 'Not rated']
	] as const) {
		it(`keeps "${words}" on a ${status} match with neither a change nor a text`, async () => {
			await show(null, status, null);
			await expect.element(page.getByTestId('match-rating')).toHaveTextContent(words);
			await expect.element(page.getByTestId('match-rating-why')).not.toBeInTheDocument();
		});
	}

	it('fits a 320px page', async () => {
		await page.viewport(320, 740);
		await show(change(-0.03), 'confirmed', GAIN);
		await expect.element(page.getByTestId('match-rating')).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
	});
});
