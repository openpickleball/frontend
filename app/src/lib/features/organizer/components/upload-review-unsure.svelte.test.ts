/**
 * After a recording whose answer was lost, the review said both "Nothing is recorded yet." and that
 * the app can't tell. Only the second is true, and it stays true after a cancelled prompt.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { MAYBE_RECORDED, NOTHING_RECORDED } from '../review-copy.js';
import { csvOf, line, previewOf } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('does not say that nothing is recorded once a recording had no clear answer', async () => {
	const lost = {
		kind: 'network',
		status: null,
		code: 'network',
		message: 'x',
		fields: {}
	} as const;
	const create = vi.mocked(services.createResultsFile);
	vi.mocked(services.previewResultsFile).mockResolvedValue(previewOf({}));
	create.mockRejectedValueOnce(new AppError(lost)).mockRejectedValueOnce(new ReauthCancelled());
	await render(UploadFormView, { event: EVENT });
	await page.getByLabelText('CSV file').upload(new File([csvOf(line())], 'results.csv'));
	await page.getByRole('button', { name: 'Check the file' }).click();
	await expect.element(page.getByText(NOTHING_RECORDED)).toBeVisible();

	const record = page.getByRole('button', { name: 'Record 1 match' });
	await record.click();
	await expect.element(page.getByText(MAYBE_RECORDED)).toBeVisible();
	await expect.element(page.getByText(NOTHING_RECORDED)).not.toBeInTheDocument();

	await record.click();
	await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2));
	await expect.element(record).not.toHaveAttribute('aria-disabled', 'true');
	await expect.element(page.getByText(NOTHING_RECORDED)).not.toBeInTheDocument();
	await expect.element(page.getByText(MAYBE_RECORDED)).toBeVisible();
});
