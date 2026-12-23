/**
 * The form stopped being busy as soon as the upload answered, before the page went
 * to the report. A second submit in between made a second results file. The form must stay
 * busy until the navigation is done.
 */
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { goto } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
import { previewOf } from '../review-testing.js';
import * as services from '../services.js';
import { EVENT, pendingFile } from '../testing.js';
import UploadFormView from './upload-form.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	createResultsFile: vi.fn(),
	previewResultsFile: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
const create = vi.mocked(services.createResultsFile);

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('stays busy through the navigation, so a second submit sends nothing', async () => {
	vi.mocked(services.previewResultsFile).mockResolvedValue(previewOf({}));
	create.mockResolvedValue(pendingFile());
	// The navigation to the report takes a while.
	vi.mocked(goto).mockImplementation(() => new Promise(() => undefined));
	await render(UploadFormView, { event: EVENT });
	await page
		.getByLabelText('CSV file')
		.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
	await page.getByRole('button', { name: 'Check the file' }).click();
	const submit = page.getByRole('button', { name: 'Record 1 match' });
	await submit.click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
	await expect.element(submit).toHaveAttribute('aria-disabled', 'true');
	(submit.element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}');
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(create).toHaveBeenCalledOnce();
});
