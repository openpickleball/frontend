/**
 * Form: an upload to an Event that ended more than 30 days ago gets the 409
 * `change_window_closed`. The form said "Reload the page to see the latest, then try again.", which
 * can never work, and still offered Upload results.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { CHANGES_CLOSED } from '../event-match-copy.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn()
}));

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

it('says that the Event is closed, and offers no other try', async () => {
	vi.mocked(services.createResultsFile).mockRejectedValue(
		new AppError({
			kind: 'conflict',
			code: 'change_window_closed',
			status: 409,
			message: "That can't be done right now. Reload the page to see the latest, then try again.",
			fields: {}
		})
	);
	await render(UploadFormView, { event: EVENT });
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	await page.getByRole('button', { name: 'Upload results' }).click();
	const problem = page.getByRole('alert');
	await expect.element(problem.getByText(CHANGES_CLOSED)).toBeVisible();
	await expect.element(problem).toHaveFocus();
	await expect.element(page.getByText(/try again/i)).not.toBeInTheDocument();
	await expect
		.element(page.getByRole('button', { name: 'Upload results' }))
		.not.toBeInTheDocument();
});
