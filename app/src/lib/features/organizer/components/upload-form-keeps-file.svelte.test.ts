/**
 * The file box shows the chosen file for as long as the form holds it. It went back to "No file
 * chosen" at the press, while a second press still sent the file.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { csvOf, line } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('still shows the chosen file after the two-factor prompt is cancelled', async () => {
	vi.mocked(services.previewResultsFile).mockRejectedValue(new ReauthCancelled());
	await render(UploadFormView, { event: EVENT });
	const input = page.getByLabelText('CSV file');
	await input.upload(new File([csvOf(line())], 'results.csv', { type: 'text/csv' }));
	const button = page.getByRole('button', { name: 'Check the file' });
	await button.click();
	await vi.waitFor(() => expect(services.previewResultsFile).toHaveBeenCalledOnce());
	await expect.element(button).not.toHaveAttribute('aria-disabled', 'true');
	const { files } = input.element() as HTMLInputElement;
	expect([...files!].map((file) => file.name)).toEqual(['results.csv']);
});
