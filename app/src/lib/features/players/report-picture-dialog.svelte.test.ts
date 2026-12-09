import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError, type AppErrorFields } from '#lib/api/index.js';
import ReportPictureDialog from './report-picture-dialog.svelte';
import * as services from './services.js';

// The service has its own tests against the mock API. Here it is a stand-in.
vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	reportPicture: vi.fn()
}));
const report = vi.mocked(services.reportPicture);
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

// A made-up player.
const CODE = 'P-9HJD-3XKB';
const NAME = 'Oren Quill';

const error = (fields: Partial<AppErrorFields>) =>
	new AppError({
		kind: 'server',
		status: 500,
		code: 'x',
		message: 'Refused.',
		fields: {},
		...fields
	});

const openButton = () => page.getByRole('button', { name: 'Report picture' });
const dialog = () => page.getByRole('dialog', { name: 'Report this picture' });
const sendButton = () => page.getByRole('button', { name: /Send report|Sending…/ });
const radio = (name: string) => page.getByRole('radio', { name });

async function openDialog() {
	await openButton().click();
	await expect.element(dialog()).toBeVisible();
}

async function send(reason = 'Violence or hate') {
	await openDialog();
	await radio(reason).click();
	await sendButton().click();
}

beforeEach(() => {
	vi.resetAllMocks();
});

describe('ReportPictureDialog', () => {
	it("opens a dialog with the four reasons in order and says the player won't know who reported", async () => {
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await openDialog();
		const names = page
			.getByRole('radio')
			.elements()
			.map((e) => e.textContent?.trim());
		expect(names).toEqual([
			'Sexual content',
			'Violence or hate',
			"This isn't the player",
			'Something else'
		]);
		await expect.element(dialog().getByText(/They won't know who reported it\./)).toBeVisible();
		await expect
			.element(
				dialog().getByText(`Your report goes to OPEN Moderators, not to ${NAME}.`, { exact: false })
			)
			.toBeVisible();
		await expect.element(page.getByRole('radiogroup')).toHaveAttribute('aria-required', 'true');
		await expect.element(dialog().getByRole('textbox')).not.toBeInTheDocument();
	});

	it('sends nothing without a reason, says so and moves focus to the group', async () => {
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await openDialog();
		await sendButton().click();
		await expect.element(dialog().getByText('Choose a reason.')).toBeVisible();
		await expect.element(radio('Sexual content')).toHaveFocus();
		await expect.element(page.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
		expect(report).not.toHaveBeenCalled();
	});

	it.each([
		['Sexual content', 'sexual_content'],
		['Violence or hate', 'violence_or_hate'],
		["This isn't the player", 'not_this_player'],
		['Something else', 'other']
	])('sends %s as %s, closes and thanks the player', async (label, reason) => {
		report.mockResolvedValue(undefined);
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await send(label);
		await expect.element(dialog()).not.toBeInTheDocument();
		expect(report).toHaveBeenCalledExactlyOnceWith(CODE, reason);
		expect(toast).toHaveBeenCalledExactlyOnceWith(
			'Thanks. OPEN Moderators will review this picture.'
		);
		await expect.element(openButton()).toHaveFocus();
	});

	it('says Sending… and sends once while the answer is out', async () => {
		let answer: () => void = () => {};
		report.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await send();
		await expect.element(sendButton()).toHaveTextContent('Sending…');
		await expect.element(sendButton()).toHaveAttribute('aria-disabled', 'true');
		await expect.element(sendButton()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).toBeVisible();
		expect(report).toHaveBeenCalledOnce();
		answer();
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it.each([
		[
			'409',
			error({ kind: 'conflict', status: 409, code: 'picture_report_exists' }),
			'You already reported this picture. OPEN Moderators will review it.'
		],
		[
			'404',
			error({ kind: 'not_found', status: 404, code: 'not_found' }),
			"This picture isn't shown anymore."
		],
		[
			'429',
			error({ kind: 'throttled', status: 429, code: 'throttled', retryAfter: 60 }),
			'Too many reports today. Try again in a minute.'
		],
		[
			'a network error',
			error({
				kind: 'network',
				status: null,
				code: 'network',
				message: "We can't reach the server. Check your connection and try again."
			}),
			"We can't reach the server. Check your connection and try again."
		]
	])(
		'keeps the dialog open and says what happened on %s, with no toast',
		async (_, cause, text) => {
			report.mockRejectedValue(cause);
			await render(ReportPictureDialog, { code: CODE, name: NAME });
			await send();
			await expect.element(dialog().getByRole('alert').getByText(text)).toBeVisible();
			await expect.element(dialog()).toBeVisible();
			await expect.element(sendButton()).toHaveTextContent('Send report');
			expect(toast).not.toHaveBeenCalled();
		}
	);

	it('offers Sign in, back to this player, when the session ended', async () => {
		report.mockRejectedValue(
			error({ kind: 'unauthenticated', status: 401, code: 'not_authenticated' })
		);
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await send();
		await expect
			.element(
				dialog()
					.getByRole('alert')
					.getByText('Your session ended. Sign in again to send the report.')
			)
			.toBeVisible();
		const link = dialog().getByRole('link', { name: 'Sign in' });
		await expect
			.element(link)
			.toHaveAttribute('href', `/account/login?next=${encodeURIComponent(`/players/${CODE}`)}`);
	});

	it('opens fresh: no reason and no message from the last time', async () => {
		report.mockRejectedValue(error({ kind: 'not_found', status: 404, code: 'not_found' }));
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await send();
		await expect.element(dialog().getByRole('alert')).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await openDialog();
		await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
		await expect.element(radio('Violence or hate')).toHaveAttribute('aria-checked', 'false');
	});

	it('never shows the reporter or the code', async () => {
		await render(ReportPictureDialog, { code: CODE, name: NAME });
		await openDialog();
		const text = dialog().element().textContent ?? '';
		expect(text).not.toContain(CODE);
		expect(text).not.toMatch(/reported by/i);
	});
});
