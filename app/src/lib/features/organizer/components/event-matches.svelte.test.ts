/** The Matches section of the Event page (plan `organizer-event-matches`, criterion 1). */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { CHANGES_IN_TRIAL } from '../event-match-copy.js';
import {
	DURING,
	IN_TRIAL,
	LEAGUE,
	eventMatch,
	matchCode,
	playedByMember,
	signInMember
} from '../event-match-testing.js';
import EventMatches from './event-matches.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listEventMatches: vi.fn()
}));
const list = vi.mocked(services.listEventMatches);

beforeEach(() => {
	vi.resetAllMocks();
	signInMember();
});
afterEach(() => session.reset());

const section = () => page.getByRole('region', { name: 'Matches' });
const rows = () => section().getByRole('list', { name: 'Matches of this Event' }).getByRole('link');
const button = (name: string) => section().getByRole('button', { name });
const networkError = () =>
	new AppError({ kind: 'network', status: null, code: 'network', message: 'x', fields: {} });

describe('EventMatches', () => {
	it('starts with the way to the form, then Add a match', async () => {
		vi.setSystemTime(DURING);
		onTestFinished(() => void vi.useRealTimers());
		list.mockResolvedValue({ items: [eventMatch()], count: 1 });
		await render(EventMatches, { event: LEAGUE });
		await expect.element(rows().first()).toBeVisible();
		const [upload, add] = section().getByRole('link').elements();
		expect(upload.textContent.trim()).toBe('Upload results');
		expect(upload.getAttribute('href')).toBe('#upload-results');
		expect(add.textContent.trim()).toBe('Add a match');
	});

	it('keeps the way to the form, with the note in place of Add a match, in the trial', async () => {
		signInMember(IN_TRIAL);
		list.mockResolvedValue({ items: [], count: 0 });
		await render(EventMatches, { event: LEAGUE });
		await expect.element(section().getByText(CHANGES_IN_TRIAL)).toBeVisible();
		await expect.element(section().getByRole('link', { name: 'Upload results' })).toBeVisible();
		await expect
			.element(section().getByRole('link', { name: 'Add a match' }))
			.not.toBeInTheDocument();
	});

	it('shows each match with both teams, the score, the date and the status, and opens its page', async () => {
		const statuses = ['pending', 'confirmed', 'disputed', 'voided'] as const;
		const items = statuses.map((status, i) =>
			eventMatch({ status, code: matchCode(`7QK2H9WD3N${i}`) })
		);
		list.mockResolvedValue({ items, count: 4 });
		await render(EventMatches, { event: LEAGUE });
		await expect.element(rows().first()).toBeVisible();
		expect(list).toHaveBeenCalledWith(LEAGUE.code, 0);
		const labels = ['Pending', 'Confirmed', 'Disputed', 'Voided'];
		for (const [i, label] of labels.entries()) {
			const row = rows().nth(i);
			await expect
				.element(row)
				.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/matches/${items[i].code}`);
			// Team A first, with its scores, then team B with its scores, as a screen reader hears it.
			await expect
				.element(row)
				.toHaveAccessibleName(
					new RegExp(
						`^Doubles · Sat 14 Nov Tamsin Vale and Oren Quill 11, 9, 11 Bea Marlowe and Kit Ashdown 7, 11, 4 .*${label}`
					)
				);
		}
	});

	it('reads the same for a member who played: no result, no "you", no ask, team A first', async () => {
		list.mockResolvedValue({
			items: [
				playedByMember({
					status: 'pending',
					ratingChange: { delta: 0.04, provisional: false, demonstration: true }
				})
			],
			count: 1
		});
		await render(EventMatches, { event: LEAGUE });
		await expect.element(rows().first()).toBeVisible();
		await expect
			.element(rows().first())
			.toHaveAccessibleName(
				/^Doubles · Sat 14 Nov Tamsin Vale and Oren Quill 11, 9, 11 Bea Marlowe and Kit Ashdown 7, 11, 4 .*Pending/
			);
		const text = section().element().textContent;
		expect(text).toContain('Pending');
		expect(text).not.toMatch(/\b(won|lost|you|your|rating)\b/i);
	});

	it('pages 20 at a time, and keeps focus in the section', async () => {
		const first = Array.from({ length: 20 }, (_, i) =>
			eventMatch({ code: matchCode(`7QK2H9WD3${'23456789ABCDEFGHJKMN'[i]}F`) })
		);
		const last = eventMatch({ code: matchCode('X4NC2GHJ9VQ') });
		list.mockImplementation(async (_event, offset) =>
			offset === 0 ? { items: first, count: 21 } : { items: [last], count: 21 }
		);
		await render(EventMatches, { event: LEAGUE });
		await expect.element(section().getByText('1–20 of 21')).toBeVisible();
		await expect.element(button('Newer')).toBeDisabled();
		await button('Older').click();
		await expect.element(section().getByText('21–21 of 21')).toHaveFocus();
		expect(list).toHaveBeenLastCalledWith(LEAGUE.code, 20);
		await expect.element(button('Older')).toBeDisabled();
		await button('Newer').click();
		await expect.element(section().getByText('1–20 of 21')).toHaveFocus();
	});

	it('has no page buttons for one page', async () => {
		list.mockResolvedValue({ items: [eventMatch()], count: 1 });
		await render(EventMatches, { event: LEAGUE });
		await expect.element(rows().first()).toBeVisible();
		await expect.element(button('Older')).not.toBeInTheDocument();
	});

	it('says it is loading, then that there are no matches', async () => {
		let answer: (page: { items: []; count: number }) => void = () => undefined;
		list.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await render(EventMatches, { event: LEAGUE });
		await expect.element(section().getByText('Loading matches…')).toBeInTheDocument();
		answer({ items: [], count: 0 });
		await expect.element(section().getByText('No matches yet')).toBeVisible();
	});

	it('offers the newest page when the page is past the end', async () => {
		const items = Array.from({ length: 20 }, () => eventMatch());
		list.mockResolvedValueOnce({
			items: items.map((m, i) => ({
				...m,
				code: matchCode(`7QK2H9WD3${'23456789ABCDEFGHJKMN'[i]}F`)
			})),
			count: 21
		});
		list.mockResolvedValueOnce({ items: [], count: 20 });
		list.mockResolvedValueOnce({ items: [eventMatch()], count: 1 });
		await render(EventMatches, { event: LEAGUE });
		await button('Older').click();
		await expect.element(section().getByText('There are no matches on this page')).toBeVisible();
		await button('Back to the newest').click();
		await expect.element(rows().first()).toBeVisible();
		expect(list).toHaveBeenLastCalledWith(LEAGUE.code, 0);
	});

	it('says why the list did not load, and tries the same page again', async () => {
		list.mockRejectedValueOnce(networkError());
		list.mockResolvedValueOnce({ items: [eventMatch()], count: 1 });
		await render(EventMatches, { event: LEAGUE });
		await expect.element(section().getByText("You're offline.")).toBeVisible();
		await button('Try again').click();
		await expect.element(rows().first()).toBeVisible();
	});

	it.each([
		['loads', () => list.mockResolvedValueOnce({ items: [eventMatch()], count: 1 })],
		['is empty', () => list.mockResolvedValueOnce({ items: [], count: 0 })],
		['fails again', () => list.mockRejectedValueOnce(networkError())]
	])('keeps focus in the section after Try again by keyboard when the list %s', async (_, next) => {
		list.mockRejectedValueOnce(networkError());
		next();
		await render(EventMatches, { event: LEAGUE });
		await expect.element(button('Try again')).toBeVisible();
		(button('Try again').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(section()).toHaveFocus();
		expect(list).toHaveBeenCalledTimes(2);
	});

	it('shows nothing of an answer for an account that is gone', async () => {
		list.mockRejectedValue(new services.AccountChanged());
		await render(EventMatches, { event: LEAGUE });
		await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
		await expect.element(section().getByText('Loading matches…')).toBeInTheDocument();
		await expect.element(section().getByRole('alert')).not.toBeInTheDocument();
	});
});
