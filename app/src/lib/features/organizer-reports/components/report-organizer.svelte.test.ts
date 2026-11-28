import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { forgetReports } from '../state.svelte.js';
import ReportOrganizer from './report-organizer.svelte';

// The service has its own tests against the mock API. Here it is a stand-in.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	reportOrganizer: vi.fn()
}));
const report = vi.mocked(services.reportOrganizer);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const MATCH = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const OTHER_MATCH = buildCode('match', 'H2ZA6TQN4CJ') as MatchCode;
// Made up. The organizer's name is never in the props, but a test checks it never shows.
const ORGANIZER_CODE = 'G-TEST-0001';
const ORGANIZER_NAME = 'Test Paddle League';
const EVENT = { name: 'Test Winter League', organizer: ORGANIZER_CODE };

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});

const created = {
	organizer: ORGANIZER_CODE,
	reason: 'ignores_disputes' as const,
	created_at: '2026-11-28T12:00:00Z'
};

const section = () => page.getByRole('region', { name: 'Event organizer' });
const openButton = () => page.getByRole('button', { name: 'Report this organizer' });
const dialog = () => page.getByRole('dialog', { name: "Report this event's organizer" });
const sendButton = () => page.getByRole('button', { name: /Send report|Sending…/ });
const radio = (name: string) => page.getByRole('radio', { name });

async function openDialog() {
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
}

/** Open the dialog, choose a reason and send. */
async function send(reason = 'It ignores disputes') {
	await openDialog();
	await radio(reason).click();
	await sendButton().click();
}

beforeEach(() => {
	vi.resetAllMocks();
	forgetReports();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

describe('ReportOrganizer', () => {
	it('shows a section with one sentence and the report button, and no organizer name or code', async () => {
		const screen = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await expect.element(section()).toBeVisible();
		await expect.element(section().getByText(/you can report it to OPEN Moderators/)).toBeVisible();
		await expect.element(openButton()).toBeVisible();
		expect(screen.container.textContent).not.toContain(ORGANIZER_CODE);
		expect(screen.container.textContent).not.toContain(ORGANIZER_NAME);
	});

	it('opens a dialog that names the Event and lists the reasons in order, with no free text', async () => {
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await openDialog();
		await expect.element(dialog().getByText('Test Winter League')).toBeVisible();
		const names = page
			.getByRole('radio')
			.elements()
			.map((e) => e.textContent?.trim());
		expect(names).toEqual([
			'It records wrong results',
			"It records matches that didn't happen",
			'It ignores disputes',
			'It misuses player data',
			'Something else'
		]);
		await expect
			.element(
				dialog().getByText(
					"The organizer never learns who reported it. A report doesn't change any match or rating by itself. OPEN Moderators review it and decide whether the organizer stays verified."
				)
			)
			.toBeVisible();
		await expect.element(dialog().getByRole('textbox')).not.toBeInTheDocument();
		const text = dialog().element().textContent ?? '';
		expect(text).not.toContain(ORGANIZER_CODE);
		expect(text).not.toContain(ORGANIZER_NAME);
	});

	it('sends nothing without a reason, says so and moves focus to the group', async () => {
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await openDialog();
		await sendButton().click();
		await expect.element(dialog().getByText('Choose a reason.')).toBeVisible();
		await expect.element(radio('It records wrong results')).toHaveFocus();
		await expect.element(page.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
		expect(report).not.toHaveBeenCalled();
	});

	it('sends the chosen reason to the Event organizer', async () => {
		report.mockResolvedValue(created);
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send('It misuses player data');
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(report).toHaveBeenCalledExactlyOnceWith(ORGANIZER_CODE, 'misuses_player_data');
	});

	it('says Sending… and sends once while the answer is out', async () => {
		let answer: (value: typeof created) => void = () => {};
		report.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send();
		await expect.element(sendButton()).toHaveTextContent('Sending…');
		await expect.element(sendButton()).toHaveAttribute('aria-disabled', 'true');
		// A pointer can't press it while it is aria-disabled, so press it with the keyboard.
		await expect.element(sendButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(report).toHaveBeenCalledOnce();
		answer(created);
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('on a 201 closes, says so in a toast, replaces the button and moves focus to the text', async () => {
		report.mockResolvedValue(created);
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send();
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(toast).toHaveBeenCalledWith('Report sent to OPEN Moderators.');
		const text = section().getByText(
			"You reported this event's organizer. OPEN Moderators will review it."
		);
		await expect.element(text).toBeVisible();
		await expect.element(text).toHaveFocus();
		await expect.element(openButton()).not.toBeInTheDocument();
	});

	it.each([
		[
			409,
			error({ kind: 'conflict', status: 409, code: 'conflict' }),
			'You already have an open report on this organizer. OPEN Moderators will review it.'
		],
		[
			404,
			error({ kind: 'not_found', status: 404, code: 'not_found' }),
			"This organizer can't be reported now. It may no longer be verified."
		]
	])(
		'on a %i closes and says where things stand, with no button',
		async (_status, cause, words) => {
			report.mockRejectedValue(cause);
			const screen = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
			await send();
			await expect.element(dialog()).not.toBeInTheDocument();
			const text = section().getByText(words);
			await expect.element(text).toHaveFocus();
			await expect.element(openButton()).not.toBeInTheDocument();
			expect(toast).not.toHaveBeenCalled();
			expect(screen.container.textContent).not.toMatch(/went wrong|couldn't/);
		}
	);

	it.each([
		[
			'a 429',
			error({ kind: 'throttled', status: 429, code: 'throttled', retryAfter: 3 * 3600 }),
			"You've sent too many reports today. Try again in 3 hours."
		],
		[
			'a 403 mfa_required',
			error({
				kind: 'forbidden',
				status: 403,
				code: 'mfa_required',
				message: 'This needs two-factor authentication. Set it up, then try again.'
			}),
			'This needs two-factor authentication. Set it up, then try again.'
		],
		[
			'no connection',
			error({ kind: 'network', status: null, code: 'network' }),
			'This needs a connection. Check it, then try again.'
		],
		['any other failure', error({}), "We couldn't send the report. Try again."]
	])(
		'on %s keeps the dialog open with an alert and the reason chosen',
		async (_name, cause, words) => {
			report.mockRejectedValue(cause);
			await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
			await send();
			await expect.element(dialog().getByRole('alert').getByText(words)).toBeVisible();
			await expect.element(radio('It ignores disputes')).toHaveAttribute('aria-checked', 'true');
			await expect.element(sendButton()).toHaveTextContent('Send report');
			await expect.element(dialog().getByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
		}
	);

	it('on a 401 asks the player to sign in again, back to this match', async () => {
		report.mockRejectedValue(error({ kind: 'unauthenticated', status: 401, code: 'unauthorized' }));
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send();
		await expect
			.element(dialog().getByText('Your session ended. Sign in again to send the report.'))
			.toBeVisible();
		await expect
			.element(dialog().getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', `/account/login?next=${encodeURIComponent(`/matches/${MATCH}`)}`);
	});

	it('closes on Cancel and on Escape, and hands focus back to the report button', async () => {
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await openDialog();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toHaveFocus();

		await openDialog();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toHaveFocus();
		expect(report).not.toHaveBeenCalled();
	});

	it('reports with the keyboard only', async () => {
		report.mockResolvedValue(created);
		await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		openButton().element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog()).toBeVisible();
		await expect.element(radio('It records wrong results')).toHaveFocus();
		// With nothing chosen yet, the arrows move focus and Space chooses.
		await userEvent.keyboard('{ArrowDown}{ArrowDown} ');
		await expect.element(radio('It ignores disputes')).toHaveAttribute('aria-checked', 'true');
		await userEvent.tab();
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toHaveFocus();
		await userEvent.tab();
		await expect.element(sendButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(report).toHaveBeenCalledExactlyOnceWith(ORGANIZER_CODE, 'ignores_disputes');
	});

	it('keeps the answer for this match for the rest of the visit, and not for another match', async () => {
		report.mockResolvedValue(created);
		const first = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send();
		await expect.element(openButton()).not.toBeInTheDocument();
		first.unmount();

		const again = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await expect.element(section().getByText(/You reported this event's organizer/)).toBeVisible();
		again.unmount();

		await render(ReportOrganizer, { event: EVENT, matchCode: OTHER_MATCH });
		await expect.element(openButton()).toBeVisible();
	});

	it('keeps an answer that comes after the player moved to another match, without moving focus', async () => {
		let answer: (value: typeof created) => void = () => {};
		report.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		const screen = await render(ReportOrganizer, { event: EVENT, matchCode: MATCH });
		await send();
		await screen.rerender({ event: EVENT, matchCode: OTHER_MATCH });
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toBeVisible();
		openButton().element().focus();
		answer(created);
		await expect.element(openButton()).toHaveFocus();
		expect(toast).not.toHaveBeenCalled();

		await screen.rerender({ event: EVENT, matchCode: MATCH });
		await expect.element(section().getByText(/You reported this event's organizer/)).toBeVisible();
	});
});
