/** Adding a match to an Event (plan `organizer-event-matches`, criterion 7). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import type { EventMatch, Match } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { forgetAnswers } from '../event-match-answers.js';
import * as services from '../services.js';
import { ADD_NOT_STARTED, CHANGES_CLOSED, CHANGES_IN_TRIAL } from '../event-match-copy.js';
import {
	DAY_AFTER,
	DURING,
	IN_TRIAL,
	LEAGUE,
	eventMatch,
	signInMember
} from '../event-match-testing.js';
import EventMatchAddPage from './event-match-add-page.svelte';
import EventMatches from './event-matches.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	listEventMatches: vi.fn(),
	addEventMatch: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const findEvent = vi.mocked(services.findOrganizerEvent);
const send = vi.mocked(services.addEventMatch);

const EVENT_PAGE = `/organizer/events/${LEAGUE.code}`;
const [tamsin, oren] = eventMatch().teamA.players;
const [bea, kit] = eventMatch().teamB.players;
const answer = (overrides: Partial<EventMatch> = {}): Match => {
	const match: Partial<EventMatch> = eventMatch(overrides);
	delete match.resultsFile;
	return match as Match;
};
const error = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });

beforeEach(() => {
	vi.resetAllMocks();
	forgetAnswers();
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	findEvent.mockResolvedValue(LEAGUE);
	vi.mocked(services.listEventMatches).mockResolvedValue({ items: [], count: 0 });
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const open = () => render(EventMatchAddPage, { code: LEAGUE.code });
const slot = (name: RegExp) => page.getByRole('combobox', { name });
const add = () => page.getByRole('button', { name: 'Add the match' });
const date = () => page.getByLabelText('Date played');

async function fillAndAdd() {
	await open();
	await slot(/^First team, first player/).fill(tamsin.code!);
	await slot(/^First team, second player/).fill(oren.code!);
	await slot(/^Second team, first player/).fill(bea.code!);
	await slot(/^Second team, second player/).fill(kit.code!);
	await page.getByRole('textbox', { name: "Game 1, first team's points" }).fill('11');
	await page.getByRole('textbox', { name: "Game 1, second team's points" }).fill('4');
	await add().click();
}

describe('EventMatchAddPage', () => {
	it('opens an empty form with no "you", dated within the Event', async () => {
		vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
		await open();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Add a match');
		await expect
			.element(page.getByRole('link', { name: 'Event', exact: true }))
			.toHaveAttribute('href', EVENT_PAGE);
		await expect.element(slot(/^First team, first player/)).toHaveValue('');
		await expect.element(date()).toHaveValue('2026-12-02');
		await expect.element(date()).toHaveAttribute('min', LEAGUE.startDate);
		await expect.element(date()).toHaveAttribute('max', '2026-12-02');
		await expect.element(page.getByRole('textbox', { name: 'Reason' })).not.toBeInTheDocument();
		expect(document.body.textContent).not.toMatch(/\b(you|your)\b/i);
	});

	it('starts on the last day once the Event is over', async () => {
		vi.setSystemTime(new Date('2026-12-30T12:00:00Z'));
		await open();
		await expect.element(date()).toHaveValue(LEAGUE.endDate);
		await expect.element(date()).toHaveAttribute('max', LEAGUE.endDate);
	});

	it('refuses a date outside the Event, with its dates', async () => {
		vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
		await open();
		await date().fill('2026-11-01');
		await add().click();
		await expect
			.element(
				page.getByText("Choose a date within the Event's dates, 2 Nov 2026 to 14 Dec 2026.").first()
			)
			.toBeVisible();
		expect(send).not.toHaveBeenCalled();
	});

	it.each([
		['a new match', { created: true }, 'Match added.'],
		[
			'one that was already recorded',
			{ created: false },
			'This match was already recorded. It is now confirmed.'
		]
	])('goes to the page of %s and says so', async (_name, { created }, words) => {
		send.mockResolvedValue({ match: answer(), created });
		await fillAndAdd();
		await vi.waitFor(() =>
			expect(goto).toHaveBeenCalledExactlyOnceWith(`${EVENT_PAGE}/matches/${eventMatch().code}`)
		);
		expect(send.mock.calls[0][0]).toBe(LEAGUE.code);
		expect(send.mock.calls[0][1]).toMatchObject({
			playedOn: '2026-12-12',
			teamA: [tamsin.code, oren.code],
			teamB: [bea.code, kit.code],
			games: [{ teamA: 11, teamB: 4 }]
		});
		expect(vi.mocked(toast).mock.calls.map(([text]) => text)).toEqual([words]);
	});

	it("goes back to the Event when it confirmed the players' own report", async () => {
		send.mockResolvedValue({ match: answer({ event: null }), created: false });
		await fillAndAdd();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledExactlyOnceWith(EVENT_PAGE));
		expect(vi.mocked(toast).mock.calls.map(([text]) => text)).toEqual([
			"The players had already reported this match. It is now confirmed. It isn't in this event's list, so you can't correct or void it here."
		]);
	});

	it('keeps the form after a duplicate', async () => {
		send.mockRejectedValue(error({ kind: 'duplicate', status: 409, code: 'duplicate_match' }));
		await fillAndAdd();
		await expect
			.element(
				page
					.getByRole('alert')
					.getByText('A match with these teams, date and score already exists.')
			)
			.toBeVisible();
		await expect.element(page.getByRole('alert')).toHaveFocus();
		await expect.element(add()).toBeVisible();
	});

	it('takes the button away when the Event can not be changed', async () => {
		send.mockRejectedValue(error({ kind: 'not_found', status: 404, code: 'not_found' }));
		await fillAndAdd();
		await expect
			.element(page.getByRole('alert').getByText(/^You can't add a match to this Event\./))
			.toBeVisible();
		await expect.element(add()).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('textbox', { name: "Game 1, first team's points" }))
			.toHaveValue('11');
	});
});

describe('when no match can be added', () => {
	const cases: [string, () => void, string][] = [
		['in the trial', () => signInMember(IN_TRIAL), CHANGES_IN_TRIAL],
		['after the 30 days', () => vi.setSystemTime(DAY_AFTER), CHANGES_CLOSED],
		[
			'before the Event starts',
			() => vi.setSystemTime(new Date('2026-10-20T12:00:00Z')),
			ADD_NOT_STARTED
		]
	];
	it.each(cases)('says why %s, on the page and on the Event page', async (_n, arrange, why) => {
		arrange();
		const screen = await open();
		await expect.element(page.getByText(why)).toBeVisible();
		await expect.element(add()).not.toBeInTheDocument();
		await screen.unmount();
		await render(EventMatches, { event: LEAGUE });
		const section = page.getByRole('region', { name: 'Matches' });
		await expect.element(section.getByText(why)).toBeVisible();
		await expect
			.element(section.getByRole('link', { name: 'Add a match' }))
			.not.toBeInTheDocument();
	});

	it('links to the form from the Event page otherwise', async () => {
		await render(EventMatches, { event: LEAGUE });
		await expect
			.element(
				page.getByRole('region', { name: 'Matches' }).getByRole('link', { name: 'Add a match' })
			)
			.toHaveAttribute('href', `${EVENT_PAGE}/matches/new`);
	});
});
