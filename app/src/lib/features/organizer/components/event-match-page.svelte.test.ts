/** A match's page for its Event's organizer (plan `organizer-event-matches`, criteria 2 and 3). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import {
	CHANGES_CLOSED,
	CHANGES_IN_TRIAL,
	OWN_DISPUTED,
	SETTLES_DISPUTE,
	VOIDED_NOTE
} from '../event-match-copy.js';
import {
	DAY_AFTER,
	DURING,
	IN_TRIAL,
	LEAGUE,
	eventMatch,
	playedByMember,
	signInMember
} from '../event-match-testing.js';
import EventMatchPage from './event-match-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventMatch: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const findEvent = vi.mocked(services.findOrganizerEvent);
const find = vi.mocked(services.findEventMatch);

beforeEach(() => {
	vi.resetAllMocks();
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	findEvent.mockResolvedValue(LEAGUE);
	find.mockResolvedValue(eventMatch());
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const open = () => render(EventMatchPage, { code: LEAGUE.code, match: eventMatch().code });
const heading = () => page.getByRole('heading', { level: 1 });
const change = () => page.getByRole('region', { name: 'Change this match' });

describe('EventMatchPage', () => {
	it('shows the score, the status and the details, and goes back to the Event', async () => {
		find.mockResolvedValue(eventMatch({ resultsFile: 'F-MOCK-0007' }));
		await open();
		await expect.element(heading()).toHaveTextContent('Doubles · Sat 14 Nov');
		expect(find).toHaveBeenCalledWith(LEAGUE.code, eventMatch().code);
		await expect.element(page.getByText('Confirmed', { exact: true })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Event', exact: true }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}`);
		const score = page.getByRole('table', { name: 'Score by game' });
		await expect.element(score.getByRole('link', { name: 'Tamsin Vale' })).toBeVisible();
		const details = page.getByRole('region', { name: 'Details' });
		await expect.element(details.getByText(eventMatch().code)).toBeVisible();
		await expect.element(details.getByText('F-MOCK-0007')).toBeVisible();
		await expect.element(details.getByRole('link')).not.toBeInTheDocument();
		expect(document.title).toBe('Doubles, 14 Nov · OPEN Pickleball');
	});

	it('has no results file line for a match no file recorded', async () => {
		await open();
		await expect.element(page.getByRole('region', { name: 'Details' })).toBeVisible();
		await expect.element(page.getByText('Results file')).not.toBeInTheDocument();
	});

	it('reads the same for a member who played: team A first, no "you", no ask', async () => {
		find.mockResolvedValue(playedByMember({ status: 'pending' }));
		await open();
		const teams = page.getByTestId('scoreboard-team');
		await expect.element(teams.first()).toMatchTextContent(/^Tamsin Vale/);
		await expect.element(page.getByText('Pending', { exact: true })).toBeVisible();
		expect(document.body.textContent).not.toContain('(you)');
		expect(document.body.textContent).not.toContain('Needs your');
	});

	it('says until which day the match can change', async () => {
		await open();
		await expect
			.element(change().getByText('You can correct or void this match until 13 Jan 2027.'))
			.toBeVisible();
	});

	it('says why instead, in the trial and once the 30 days are over', async () => {
		signInMember(IN_TRIAL);
		const trial = await open();
		await expect.element(change().getByText(CHANGES_IN_TRIAL)).toBeVisible();
		await expect.element(change().getByText(/until/)).not.toBeInTheDocument();
		await trial.unmount();
		signInMember();
		vi.setSystemTime(DAY_AFTER);
		await open();
		await expect.element(change().getByText(CHANGES_CLOSED)).toBeVisible();
		await expect.element(change().getByText(/until/)).not.toBeInTheDocument();
	});

	it('says a change settles a dispute, and where to keep the score', async () => {
		find.mockResolvedValue(eventMatch({ status: 'disputed' }));
		await open();
		await expect.element(change().getByText(SETTLES_DISPUTE)).toBeVisible();
		await expect
			.element(change().getByRole('link', { name: 'Settle the dispute' }))
			.toHaveAttribute('href', `/matches/${eventMatch().code}`);
	});

	it('leaves a disputed match the member played in to another member', async () => {
		expect(OWN_DISPUTED).toBe(
			'You played in this match and it is disputed, so another member of your organizer has to change it.'
		);
		find.mockResolvedValue(playedByMember({ status: 'disputed' }));
		await open();
		await expect.element(change().getByText(OWN_DISPUTED)).toBeVisible();
		await expect.element(change().getByRole('link')).not.toBeInTheDocument();
		await expect.element(change().getByText(/until/)).not.toBeInTheDocument();
	});

	it('says a voided match does not count, with nothing to change', async () => {
		find.mockResolvedValue(eventMatch({ status: 'voided' }));
		await open();
		await expect.element(page.getByText(VOIDED_NOTE)).toBeVisible();
		await expect.element(change()).not.toBeInTheDocument();
	});

	it('says so when the Event does not have the match', async () => {
		find.mockResolvedValue(null);
		await open();
		await expect
			.element(page.getByText("We couldn't find this match in this Event."))
			.toBeVisible();
		await expect.element(heading()).toHaveTextContent('Match');
		await expect.element(page.getByRole('link', { name: 'Event', exact: true })).toBeVisible();
	});

	it('offers Try again after a failed read', async () => {
		find.mockRejectedValueOnce(
			new AppError({ kind: 'network', status: null, code: 'network', message: 'x', fields: {} })
		);
		await open();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(heading()).toHaveTextContent('Doubles · Sat 14 Nov');
	});

	it('asks for two-factor first, and reads no match without it', async () => {
		session.mfaEnrolled = false;
		await open();
		await expect
			.element(page.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		expect(find).not.toHaveBeenCalled();
	});

	it('clears the match when another account signs in, and reads it again for that one', async () => {
		await open();
		await expect.element(heading()).toHaveTextContent('Doubles · Sat 14 Nov');
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		await expect.element(page.getByRole('table')).not.toBeInTheDocument();
		expect(find).toHaveBeenCalledTimes(1);
		session.organizers = [{ ...IN_TRIAL }];
		session.mfaEnrolled = true;
		await expect.element(change().getByText(CHANGES_IN_TRIAL)).toBeVisible();
		expect(find).toHaveBeenCalledTimes(2);
	});
});
