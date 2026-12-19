import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import * as services from '../services.js';
import { sampleMatch } from '../testing.js';
import SettleSection from './settle-section.svelte';

// The service has its own tests against the mock API. Here it is a stand-in.
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	resolveDispute: vi.fn(),
	standingAfterSettle: vi.fn()
}));
const resolve = vi.mocked(services.resolveDispute);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const MATCH = sampleMatch({ status: 'disputed' });
const CODE = MATCH.code;

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});

const openButton = () => page.getByRole('button', { name: 'Confirm or void' });
const dialog = () => page.getByRole('dialog', { name: 'Settle this dispute' });
const sendButton = () => page.getByRole('button', { name: /Settle the dispute|Sending…/ });
const radio = (name: RegExp) => page.getByRole('radio', { name });
const reason = () => dialog().getByRole('textbox', { name: 'Reason' });

async function openDialog() {
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
}

/** Open the dialog, choose an outcome, give a reason and send. */
async function send(outcome = /Confirm the score/, text = 'Checked the score sheet.') {
	await openDialog();
	await radio(outcome).click();
	await reason().fill(text);
	await sendButton().click();
}

const onconflict = vi.fn();

beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(services.standingAfterSettle).mockResolvedValue('counts');
});

const renderSection = () => render(SettleSection, { code: CODE, onconflict });

describe('SettleDialog', () => {
	it('asks for a choice and a reason, with the note next to the field', async () => {
		await renderSection();
		await openDialog();
		const names = page
			.getByRole('radio')
			.elements()
			.map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
		expect(names).toEqual([
			"Confirm the score The match counts, unless it's on hold.",
			"Void the match It doesn't count."
		]);
		await expect.element(reason()).toHaveAttribute('maxlength', '1000');
		await expect
			.element(
				dialog().getByText(
					"The reason is kept in the match's record, which can't be erased. Don't name a player in it."
				)
			)
			.toBeVisible();
	});

	it('sends nothing with no choice, says so and moves focus to the group', async () => {
		await renderSection();
		await openDialog();
		await reason().fill('Checked.');
		await sendButton().click();
		await expect.element(dialog().getByText('Choose how to settle it.')).toBeVisible();
		await expect.element(radio(/Confirm the score/)).toHaveFocus();
		expect(resolve).not.toHaveBeenCalled();
	});

	it.each([
		['a blank reason', ''],
		['a reason of only spaces', '   ']
	])('sends nothing with %s, says so and moves focus to the field', async (_name, text) => {
		await renderSection();
		await openDialog();
		await radio(/Void the match/).click();
		await reason().fill(text);
		await sendButton().click();
		await expect.element(dialog().getByText('Enter a reason.')).toBeVisible();
		await expect.element(reason()).toHaveFocus();
		await expect.element(reason()).toHaveAttribute('aria-invalid', 'true');
		expect(resolve).not.toHaveBeenCalled();
	});

	it.each([
		['confirmed', /Confirm the score/, 'Dispute settled. The match counts.'],
		['voided', /Void the match/, 'Dispute settled. The match was voided.']
	] as const)(
		'settles as %s with the trimmed reason, says so and goes to the organizer area',
		async (outcome, label, words) => {
			resolve.mockResolvedValue({ ...MATCH, status: outcome });
			await renderSection();
			await send(label, '  Checked the score sheet.  ');
			expect(resolve).toHaveBeenCalledExactlyOnceWith(CODE, outcome, 'Checked the score sheet.');
			await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(words));
			expect(goto).toHaveBeenCalledWith('/organizer');
		}
	);

	it('says Sending… and sends once while the answer is out', async () => {
		let answer: (value: typeof MATCH) => void = () => {};
		resolve.mockReturnValue(new Promise((done) => (answer = done)));
		await renderSection();
		await send();
		await expect.element(sendButton()).toHaveTextContent('Sending…');
		await expect.element(sendButton()).toHaveAttribute('aria-disabled', 'true');
		await expect.element(sendButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(resolve).toHaveBeenCalledOnce();
		answer({ ...MATCH, status: 'confirmed' });
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/organizer'));
	});

	it('on a 409 closes and hands the match page the conflict', async () => {
		resolve.mockRejectedValue(error({ kind: 'conflict', status: 409, code: 'conflict' }));
		await renderSection();
		await send();
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(onconflict).toHaveBeenCalledOnce();
		expect(goto).not.toHaveBeenCalled();
	});

	it("on a 404 closes, says the member can't settle it, hides the controls and focuses the text", async () => {
		resolve.mockRejectedValue(error({ kind: 'not_found', status: 404, code: 'not_found' }));
		await renderSection();
		await send();
		await expect.element(dialog()).not.toBeInTheDocument();
		const text = page.getByText(
			"You can't settle this dispute. You may no longer be a member of its organizer."
		);
		await expect.element(text).toBeVisible();
		await expect.element(text).toHaveFocus();
		await expect.element(openButton()).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Correct the score' }))
			.not.toBeInTheDocument();
	});

	it("shows a 422's message on the reason field", async () => {
		resolve.mockRejectedValue(
			error({
				kind: 'validation',
				status: 422,
				code: 'validation_error',
				fields: { reason: ['String should have at least 1 character'] }
			})
		);
		await renderSection();
		await send();
		await expect
			.element(dialog().getByText('String should have at least 1 character'))
			.toBeVisible();
		await expect.element(reason()).toHaveAttribute('aria-invalid', 'true');
	});

	it.each([
		[
			'a 403 mfa_required',
			error({
				kind: 'forbidden',
				status: 403,
				code: 'mfa_required',
				message: 'Two-factor authentication is required.'
			}),
			'Two-factor authentication is required.'
		],
		[
			'no connection',
			error({ kind: 'network', status: null, code: 'network' }),
			'This needs a connection. Check it, then try again.'
		]
	])(
		'on %s keeps the dialog open with an alert that takes focus, and keeps what was entered',
		async (_name, cause, words) => {
			resolve.mockRejectedValue(cause);
			await renderSection();
			await send(/Void the match/, 'Not played.');
			const alert = dialog().getByRole('alert');
			await expect.element(alert.getByText(words)).toBeVisible();
			await expect.element(alert).toHaveFocus();
			await expect.element(radio(/Void the match/)).toHaveAttribute('aria-checked', 'true');
			await expect.element(reason()).toHaveValue('Not played.');
		}
	);

	it('closes on Cancel and on Escape, and hands focus back to its button', async () => {
		await renderSection();
		await openDialog();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toHaveFocus();

		await openDialog();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(openButton()).toHaveFocus();
		expect(resolve).not.toHaveBeenCalled();
	});

	it('settles with the keyboard only', async () => {
		resolve.mockResolvedValue({ ...MATCH, status: 'confirmed' });
		await renderSection();
		openButton().element().focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog()).toBeVisible();
		await expect.element(radio(/Confirm the score/)).toHaveFocus();
		await userEvent.keyboard(' ');
		await expect.element(radio(/Confirm the score/)).toHaveAttribute('aria-checked', 'true');
		await userEvent.tab();
		await expect.element(reason()).toHaveFocus();
		await userEvent.keyboard('Checked the score sheet.');
		await userEvent.tab();
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toHaveFocus();
		await userEvent.tab();
		await expect.element(sendButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await vi.waitFor(() =>
			expect(resolve).toHaveBeenCalledExactlyOnceWith(CODE, 'confirmed', 'Checked the score sheet.')
		);
	});
});
