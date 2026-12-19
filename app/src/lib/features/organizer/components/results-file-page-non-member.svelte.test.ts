/**
 * Report page: After another account signed in on this device, the page read the
 * report again as soon as that account's memberships were known, even when they were empty. A
 * non-member then sent `GET organizer/results-files` and read organizer wording before the route
 * answered not found. A non-member must send no organizer request and see no such wording.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { REPORT_NOT_FOUND } from '../copy.js';
import * as services from '../services.js';
import { sampleResultsFile } from '../testing.js';
import ResultsFilePage from './results-file-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getResultsFile: vi.fn()
}));
const read = vi.mocked(services.getResultsFile);

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: 'G-K7MQ-2RD4',
			name: 'Larkspur Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('sends no report read and shows no organizer wording for a non-member who signs in', async () => {
	read.mockResolvedValueOnce(sampleResultsFile());
	read.mockRejectedValue(
		new AppError({ kind: 'not_found', status: 404, code: 'not_found', message: 'x', fields: {} })
	);
	await render(ResultsFilePage, { code: 'F-MOCK-0001' });
	await expect.element(page.getByRole('table')).toBeVisible();

	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	await new Promise((resolve) => setTimeout(resolve, 300));
	expect(read).toHaveBeenCalledOnce();
	await expect.element(page.getByText(REPORT_NOT_FOUND)).not.toBeInTheDocument();
	// Whole words: the trail's "Organize" and "Results file" follow each other with no space.
	await expect.element(page.getByText(/\borganizers?\b/i)).not.toBeInTheDocument();
});
