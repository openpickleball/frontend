/** Voiding a match from its page (plan `organizer-event-matches`, criteria 3, 4 and 8 to 11). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import type { EventMatch, Match } from '#lib/domain/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { CHANGES_CLOSED, VOIDED_NOTE } from '../event-match-copy.js';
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
	findEventMatch: vi.fn(),
	voidEventMatch: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
const findEvent = vi.mocked(services.findOrganizerEvent);
const find = vi.mocked(services.findEventMatch);
const send = vi.mocked(services.voidEventMatch);

const MATCH = eventMatch({ resultsFile: 'F-MOCK-0007' });
const CODE = MATCH.code;
/** The answer is a plain match: it has no results file. */
const voided = (): Match => {
	const match: Partial<EventMatch> = eventMatch({ status: 'voided' });
	delete match.resultsFile;
	return match as Match;
};
const error = (fields: Partial<AppErrorFields>) =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {}, ...fields });
const CONFLICT = error({ kind: 'conflict', status: 409, code: 'conflict' });
const NOT_FOUND = error({ kind: 'not_found', status: 404, code: 'not_found' });

beforeEach(() => {
	vi.resetAllMocks();
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	signInMember();
	findEvent.mockResolvedValue(LEAGUE);
	find.mockResolvedValue(MATCH);
});
afterEach(() => {
	session.reset();
	vi.useRealTimers();
});

const open = () => render(EventMatchPage, { code: LEAGUE.code, match: CODE });
const openButton = () => page.getByRole('button', { name: 'Void this match' });
const dialog = () => page.getByRole('dialog', { name: 'Void this match?' });
const reason = () => dialog().getByRole('textbox', { name: 'Reason' });
const submit = () => dialog().getByRole('button', { name: 'Void the match' });
const alert = () => dialog().getByRole('alert');

async function openDialog() {
	await open();
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
}
async function sendVoid(text = 'Recorded twice.') {
	await openDialog();
	await reason().fill(text);
	await submit().click();
}

describe('voiding a match', () => {
	it('is offered until the 30 days end, and not in the trial or for a voided match', async () => {
		const first = await open();
		await expect.element(openButton()).toBeVisible();
		await first.unmount();
		vi.setSystemTime(DAY_AFTER);
		const second = await open();
		await expect.element(page.getByText(CHANGES_CLOSED)).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
		await second.unmount();
		vi.setSystemTime(DURING);
		signInMember(IN_TRIAL);
		const third = await open();
		await expect.element(page.getByRole('region', { name: 'Change this match' })).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
		await third.unmount();
		signInMember();
		find.mockResolvedValue(playedByMember({ status: 'disputed' }));
		const fourth = await open();
		await expect.element(page.getByRole('region', { name: 'Change this match' })).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
		await fourth.unmount();
		find.mockResolvedValue(eventMatch({ status: 'voided' }));
		await open();
		await expect.element(page.getByText(VOIDED_NOTE)).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
	});

	it('says what it does, and asks for a reason that is kept', async () => {
		await openDialog();
		await expect
			.element(
				dialog().getByText('The match stops counting, and its players are told.', { exact: true })
			)
			.toBeVisible();
		await expect.element(reason()).toHaveFocus();
		await expect.element(reason()).toHaveAttribute('maxlength', '1000');
		await submit().click();
		await expect.element(dialog().getByText('Enter a reason.')).toBeVisible();
		await expect.element(reason()).toHaveFocus();
		expect(send).not.toHaveBeenCalled();
	});

	it('shows the match voided, keeps its results file, says so and moves focus', async () => {
		send.mockResolvedValue(voided());
		await sendVoid('  Recorded twice.  ');
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(send).toHaveBeenCalledExactlyOnceWith(CODE, 'Recorded twice.');
		expect(toast).toHaveBeenCalledExactlyOnceWith('Match voided.');
		await expect.element(page.getByText('Voided', { exact: true })).toBeVisible();
		await expect
			.element(page.getByText("This match was voided. It doesn't count.", { exact: true }))
			.toBeVisible();
		await expect.element(page.getByText('F-MOCK-0007')).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		// What the answer returned, not another read.
		expect(find).toHaveBeenCalledOnce();
	});

	it('keeps the dialog and the reason after Cancel on the two-factor step', async () => {
		send.mockRejectedValue(new ReauthCancelled());
		await sendVoid();
		await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
		await expect.element(submit()).toHaveAttribute('aria-disabled', 'false');
		await expect.element(reason()).toHaveValue('Recorded twice.');
		await expect.element(alert()).not.toBeInTheDocument();
		expect(toast).not.toHaveBeenCalled();
	});

	it('keeps the reason and the button after a lost connection, and takes focus', async () => {
		send.mockRejectedValue(error({ kind: 'network', status: null, code: 'network' }));
		await sendVoid();
		await expect
			.element(
				alert().getByText(
					"We can't tell if this was saved. Check the Event's matches before you try again."
				)
			)
			.toBeVisible();
		await expect.element(alert()).toHaveFocus();
		await expect.element(reason()).toHaveValue('Recorded twice.');
		await expect.element(submit()).toBeVisible();
	});

	it('puts a 422 on the reason', async () => {
		send.mockRejectedValue(
			error({ kind: 'validation', status: 422, fields: { reason: ['Give a reason.'] } })
		);
		await sendVoid();
		await expect.element(dialog().getByText('Give a reason.')).toBeVisible();
		await expect.element(reason()).toHaveFocus();
		await expect.element(reason()).toHaveAttribute('aria-invalid', 'true');
	});

	it('says a conflict next to the reason with no way to send again, and reads the match again', async () => {
		send.mockRejectedValue(CONFLICT);
		await openDialog();
		find.mockResolvedValue(eventMatch({ status: 'voided' }));
		await reason().fill('Recorded twice.');
		await submit().click();
		await expect
			.element(
				alert().getByText('This match was already corrected or voided, so nothing was changed now.')
			)
			.toBeVisible();
		await expect.element(alert()).toHaveFocus();
		await expect.element(reason()).toHaveValue('Recorded twice.');
		await expect.element(submit()).not.toBeInTheDocument();
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(2));
		await dialog().getByRole('button', { name: 'Close', exact: true }).first().click();
		await expect.element(page.getByText(VOIDED_NOTE)).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
	});

	it('replaces the controls with a sentence after a 404, and reads the match again', async () => {
		send.mockRejectedValue(NOT_FOUND);
		await sendVoid();
		await expect.element(alert()).toHaveFocus();
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(2));
		await dialog().getByRole('button', { name: 'Close', exact: true }).first().click();
		await expect.element(dialog()).not.toBeInTheDocument();
		const sentence = page
			.getByRole('region', { name: 'Change this match' })
			.getByText(/^You can't change this match\. If you played in it and it was disputed/);
		await expect.element(sentence).toBeVisible();
		await expect.element(sentence).toHaveFocus();
		await expect.element(openButton()).not.toBeInTheDocument();
		await expect.element(page.getByText(/until 13 Jan 2027/)).not.toBeInTheDocument();
	});

	it('keeps the match on screen when reading it again fails', async () => {
		send.mockRejectedValue(CONFLICT);
		await openDialog();
		find.mockRejectedValue(error({ kind: 'network', status: null }));
		await reason().fill('Recorded twice.');
		await submit().click();
		await vi.waitFor(() => expect(find).toHaveBeenCalledTimes(2));
		await dialog().getByRole('button', { name: 'Close', exact: true }).first().click();
		await expect.element(page.getByRole('table', { name: 'Score by game' })).toBeVisible();
		await expect.element(openButton()).not.toBeInTheDocument();
	});

	it('can not be closed or sent twice while it is on its way', async () => {
		let answer: (match: Match) => void = () => undefined;
		send.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await sendVoid();
		const sending = dialog().getByRole('button', { name: 'Sending…' });
		await expect.element(sending).toBeVisible();
		// A locator's click would wait for the button to be enabled.
		(sending.element() as HTMLElement).click();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).toBeVisible();
		expect(send).toHaveBeenCalledOnce();
		answer(voided());
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('does nothing with an answer for an account that has left', async () => {
		let refuse: (cause: unknown) => void = () => undefined;
		send.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
		await sendVoid();
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		session.organizers = [{ ...IN_TRIAL, in_trial: false }];
		session.mfaEnrolled = true;
		await expect.element(dialog()).not.toBeInTheDocument();
		refuse(new services.AccountChanged());
		await expect.element(openButton()).toBeVisible();
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
		expect(toast).not.toHaveBeenCalled();
		// The other account starts with an empty reason.
		await openButton().click();
		await expect.element(reason()).toHaveValue('');
	});
});
