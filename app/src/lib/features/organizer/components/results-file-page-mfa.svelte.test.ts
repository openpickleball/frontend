/**
 * Defect F11: a 403 `mfa_required` on the report read said "Uploading results needs two-factor
 * sign-in." on a page that only reads. It must say reading the report needs it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import ResultsFilePage from './results-file-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getResultsFile: vi.fn()
}));

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = null;
});
afterEach(() => session.reset());

it('says reading the report needs two-factor, with the setup link', async () => {
	vi.mocked(services.getResultsFile).mockRejectedValue(
		new AppError({ kind: 'forbidden', status: 403, code: 'mfa_required', message: 'x', fields: {} })
	);
	await render(ResultsFilePage, { code: 'F-MOCK-0001' });
	await expect
		.element(page.getByText(/Reading this report needs two-factor sign-in/))
		.toBeVisible();
	await expect.element(page.getByText(/Uploading/)).not.toBeInTheDocument();
	await expect
		.element(page.getByRole('link', { name: 'Set up two-factor' }))
		.toHaveAttribute('href', '/profile/two-factor');
});
