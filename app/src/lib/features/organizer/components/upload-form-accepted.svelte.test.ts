/**
 * Defect G2 (form): after "We received your file … There's no need to send it again." the form
 * still offered Upload results. It must not invite a resubmit: no submit, and a way back.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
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

it('offers no resubmit once the file was received, and links back to the Events', async () => {
	vi.mocked(services.createResultsFile).mockRejectedValue(new services.UploadAccepted(null));
	await render(UploadFormView, { event: EVENT });
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	await page.getByRole('checkbox', { name: 'Every player in this file is 13 or older.' }).click();
	await page.getByRole('button', { name: 'Upload results' }).click();
	await expect.element(page.getByText(/no need to send it again/i)).toBeVisible();
	await expect
		.element(page.getByRole('button', { name: 'Upload results' }))
		.not.toBeInTheDocument();
	await expect
		.element(page.getByRole('link', { name: 'Back to Events' }))
		.toHaveAttribute('href', '/organizer');
});
