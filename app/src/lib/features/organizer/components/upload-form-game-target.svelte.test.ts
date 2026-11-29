/**
 * Defect F8: a game target error moved focus nowhere (no element had the field's id), and the
 * radio group was not tied to its message. Focus must land on the chosen target, and the group
 * must be marked invalid and described by the message.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('focuses the chosen target and ties the group to its error', async () => {
	vi.mocked(services.createResultsFile).mockRejectedValue(
		new AppError({
			kind: 'validation',
			status: 422,
			code: 'validation_error',
			message: 'x',
			fields: { 'form.game_target': ['Input should be 11, 15 or 21'] }
		})
	);
	await render(UploadFormView, { event: EVENT });
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	await page.getByRole('checkbox', { name: 'Every player in this file is 13 or older.' }).click();
	await page.getByRole('button', { name: 'Upload results' }).click();
	const message = page.getByText('Input should be 11, 15 or 21');
	await expect.element(message).toBeVisible();
	await expect.element(page.getByRole('radio', { name: '11' })).toHaveFocus();
	const group = page.getByRole('radiogroup');
	await expect.element(group).toHaveAttribute('aria-invalid', 'true');
	const errorId = (message.element() as HTMLElement).closest('[data-slot="field-error"]')?.id;
	expect(errorId).toBeTruthy();
	expect(group.element().getAttribute('aria-describedby')?.split(' ')).toContain(errorId);
});
