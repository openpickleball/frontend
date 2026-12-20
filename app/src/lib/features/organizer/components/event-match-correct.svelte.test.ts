/** Correcting a match of an Event (plan `organizer-event-matches`, criteria 5, 6 and 8 to 11). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { buildCode, type EventMatch, type Match } from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { forgetAnswers } from '../event-match-answers.js';
import * as services from '../services.js';
import {
	CHANGES_CLOSED,
	CHANGES_IN_TRIAL,
	OWN_DISPUTED,
	VOIDED_NOTE
} from '../event-match-copy.js';
import {
	DAY_AFTER,
	DURING,
	IN_TRIAL,
	LEAGUE,
	MEMBER,
	eventMatch,
	matchCode,
	playedByMember,
	signInMember
} from '../event-match-testing.js';
import EventMatchCorrectPage from './event-match-correct-page.svelte';
import EventMatchPage from './event-match-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	findOrganizerEvent: vi.fn(),
	findEventMatch: vi.fn(),
	correctEventMatch: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const findEvent = vi.mocked(services.findOrganizerEvent);
const find = vi.mocked(services.findEventMatch);
const send = vi.mocked(services.correctEventMatch);

const MATCH = eventMatch();
const CODE = MATCH.code;
const NEW_CODE = matchCode('X4NC2GHJ9VQ');
const NEW_PLAYER = buildCode('player', 'V8K3M5R');
const [tamsin, oren] = MATCH.teamA.players;
const [bea, kit] = MATCH.teamB.players;
const answer = (status: Match['status'] = 'confirmed'): Match => {
	const match: Partial<EventMatch> = eventMatch({ code: NEW_CODE, status });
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
	find.mockResolvedValue(MATCH);
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const open = () => render(EventMatchCorrectPage, { code: LEAGUE.code, match: CODE });
const reason = () => page.getByRole('textbox', { name: 'Reason' });
const save = () => page.getByRole('button', { name: 'Save the correction' });
const score = (name: string) => page.getByRole('textbox', { name });

async function fixScore() {
	await open();
	await score("Game 1, second team's points").fill('9');
	await reason().fill('The sheet says 11 to 9.');
	await save().click();
}

describe('EventMatchCorrectPage', () => {
	it('opens the form filled in from team A, with every player changeable and no "you"', async () => {
		find.mockResolvedValue(playedByMember());
		await open();
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Correct this match');
		await expect
			.element(page.getByRole('link', { name: 'Match', exact: true }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/matches/${CODE}`);
		for (const { displayName } of [tamsin, oren, bea, kit]) {
			await expect
				.element(page.getByRole('button', { name: `Remove ${displayName}` }))
				.toBeVisible();
		}
		await expect.element(page.getByRole('heading', { name: 'First team' })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Second team' })).toBeVisible();
		await expect.element(score("Game 2, first team's points")).toHaveValue('9');
		await expect.element(page.getByLabelText('Date played')).toHaveValue('2026-11-14');
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		expect(document.body.textContent).not.toMatch(/\b(you|your)\b/i);
		await expect
			.element(page.getByText('A player left out is told the match no longer counts for them.'))
			.toBeVisible();
	});

	it('sends the changes and the reason, and goes to the corrected match', async () => {
		send.mockResolvedValue(answer());
		await fixScore();
		await vi.waitFor(() =>
			expect(goto).toHaveBeenCalledExactlyOnceWith(
				`/organizer/events/${LEAGUE.code}/matches/${NEW_CODE}`
			)
		);
		const [code, input, why] = send.mock.calls[0];
		expect(code).toBe(CODE);
		expect(input.games[0]).toEqual({ teamA: 11, teamB: 9 });
		expect(input.teamA).toEqual([tamsin.code, oren.code]);
		expect(why).toBe('The sheet says 11 to 9.');
		expect(toast).toHaveBeenCalledExactlyOnceWith('Correction saved.');
	});

	it('can swap a player and change to singles', async () => {
		send.mockResolvedValue(answer());
		await open();
		await page.getByRole('button', { name: `Remove ${tamsin.displayName}` }).click();
		await page.getByRole('combobox', { name: /^First team, first player/ }).fill(NEW_PLAYER);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await reason().fill('Wrong player.');
		await save().click();
		await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
		expect(send.mock.calls[0][1]).toMatchObject({
			format: 'singles',
			teamA: [NEW_PLAYER],
			teamB: [bea.code]
		});
	});

	it('says when the corrected match still waits for confirmation', async () => {
		find.mockResolvedValue(eventMatch({ status: 'pending' }));
		send.mockResolvedValue(answer('pending'));
		await fixScore();
		await vi.waitFor(() =>
			expect(toast).toHaveBeenCalledExactlyOnceWith(
				'Correction saved. The match still waits for its players to confirm it.'
			)
		);
	});

	it('shows the corrected match from the answer, without reading it again', async () => {
		send.mockResolvedValue(answer());
		const first = await open();
		await reason().fill('Checked.');
		await save().click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
		await first.unmount();
		find.mockClear();
		await render(EventMatchPage, { code: LEAGUE.code, match: NEW_CODE });
		await expect
			.element(page.getByRole('region', { name: 'Details' }).getByText(NEW_CODE))
			.toBeVisible();
		expect(find).not.toHaveBeenCalled();
	});

	it('opens with an empty slot for a hidden player, and says why', async () => {
		find.mockResolvedValue(
			eventMatch({
				teamB: { side: 'b', players: [{ code: null, displayName: 'Deleted player' }, kit] }
			})
		);
		await open();
		await expect
			.element(
				page.getByText(
					"This match has a deleted or inactive player, so the app can't fill in their place. Enter their OPEN code if you have it, or go back and void the match instead."
				)
			)
			.toBeVisible();
		const slot = page.getByRole('combobox', { name: /^Second team, first player/ });
		await expect.element(slot).toHaveValue('');
		await reason().fill('Checked.');
		await save().click();
		await expect
			.element(page.getByText("Add the second team's first player.").first())
			.toBeVisible();
		expect(send).not.toHaveBeenCalled();
	});

	it('keeps what was entered after Cancel on the two-factor step', async () => {
		send.mockRejectedValue(new ReauthCancelled());
		await fixScore();
		await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
		await expect.element(save()).toBeVisible();
		await expect.element(reason()).toHaveValue('The sheet says 11 to 9.');
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(goto).not.toHaveBeenCalled();
	});

	it.each([
		[
			'a lost connection',
			{ kind: 'network', status: null, code: 'network' },
			"We can't tell if this was saved. Check the Event's matches before you try again."
		],
		[
			'a duplicate',
			{ kind: 'duplicate', status: 409, code: 'duplicate_match' },
			'A match with these teams, date and score already exists.'
		]
	] as const)('keeps the form and the button after %s', async (_name, fields, message) => {
		send.mockRejectedValue(error(fields));
		await fixScore();
		await expect.element(page.getByRole('alert').getByText(message)).toBeVisible();
		await expect.element(page.getByRole('alert')).toHaveFocus();
		await expect.element(reason()).toHaveValue('The sheet says 11 to 9.');
		await expect.element(save()).toBeVisible();
	});

	it('takes the button away after a conflict, keeps the form and reads the match again', async () => {
		send.mockRejectedValue(error({ kind: 'conflict', status: 409, code: 'conflict' }));
		await open();
		await reason().fill('Checked.');
		find.mockResolvedValue(eventMatch({ status: 'voided' }));
		await save().click();
		const alert = page.getByRole('alert');
		await expect
			.element(
				alert.getByText('This match was already corrected or voided, so nothing was changed now.')
			)
			.toBeVisible();
		await expect.element(alert).toHaveFocus();
		await expect.element(save()).not.toBeInTheDocument();
		await expect.element(page.getByText('Voided', { exact: true })).toBeVisible();
		await expect.element(reason()).toHaveValue('Checked.');
		expect(find).toHaveBeenCalledTimes(2);
	});

	it('leaves a sentence on the match page after a 404', async () => {
		send.mockRejectedValue(error({ kind: 'not_found', status: 404, code: 'not_found' }));
		const first = await open();
		await reason().fill('Checked.');
		await save().click();
		await expect.element(page.getByRole('alert')).toHaveFocus();
		await expect.element(save()).not.toBeInTheDocument();
		await first.unmount();
		await render(EventMatchPage, { code: LEAGUE.code, match: CODE });
		const change = page.getByRole('region', { name: 'Change this match' });
		await expect
			.element(change.getByText(/^You can't change this match\. If you played in it/))
			.toBeVisible();
		await expect.element(change.getByRole('link')).not.toBeInTheDocument();
		await expect.element(change.getByRole('button')).not.toBeInTheDocument();
	});

	it('opens no form when the match can not change, and says why', async () => {
		const cases: [() => void, string][] = [
			[() => signInMember(IN_TRIAL), CHANGES_IN_TRIAL],
			[() => vi.setSystemTime(DAY_AFTER), CHANGES_CLOSED],
			[() => find.mockResolvedValue(playedByMember({ status: 'disputed' })), OWN_DISPUTED],
			[() => find.mockResolvedValue(eventMatch({ status: 'voided' })), VOIDED_NOTE]
		];
		for (const [arrange, sentence] of cases) {
			signInMember();
			vi.setSystemTime(DURING);
			find.mockResolvedValue(MATCH);
			arrange();
			const screen = await open();
			await expect.element(page.getByText(sentence)).toBeVisible();
			await expect.element(save()).not.toBeInTheDocument();
			await screen.unmount();
		}
	});

	it('says a correction settles a dispute', async () => {
		find.mockResolvedValue(eventMatch({ status: 'disputed' }));
		await open();
		await expect.element(page.getByText(/It also settles the dispute\./)).toBeVisible();
	});

	it('drops an answer for an account that has left, with what it entered', async () => {
		let refuse: (cause: unknown) => void = () => undefined;
		send.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
		await fixScore();
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		session.organizers = [MEMBER];
		session.mfaEnrolled = true;
		refuse(new services.AccountChanged());
		await expect.element(reason()).toHaveValue('');
		expect(goto).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('keeps nothing in the browser', async () => {
		const before = [localStorage.length, sessionStorage.length];
		await open();
		await reason().fill('Checked.');
		await score("Game 1, second team's points").fill('3');
		expect([localStorage.length, sessionStorage.length]).toEqual(before);
	});
});

describe('the match page', () => {
	it('links to the correction', async () => {
		await render(EventMatchPage, { code: LEAGUE.code, match: CODE });
		await expect
			.element(page.getByRole('link', { name: 'Correct this match' }))
			.toHaveAttribute('href', `/organizer/events/${LEAGUE.code}/matches/${CODE}/correct`);
	});
});
