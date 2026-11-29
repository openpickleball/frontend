/**
 * After the account left, the report page showed only its title, since no state
 * matched. Signed out, it shows that it is loading while the guard moves on. For another member
 * signed in, it reads the report again for that account, which the backend refuses to anyone but
 * the uploader.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import { LOADING_REPORT, REPORT_NOT_FOUND } from '../copy.js';
import * as services from '../services.js';
import { sampleResultsFile } from '../testing.js';
import ResultsFilePage from './results-file-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getResultsFile: vi.fn()
}));
const read = vi.mocked(services.getResultsFile);

const MEMBER: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('ResultsFilePage after the account left', () => {
	it('shows that it is loading after a sign-out, not a blank page', async () => {
		read.mockResolvedValue(sampleResultsFile());
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByRole('table')).toBeVisible();
		session.apply({ status: 'signed_out' });
		await expect.element(page.getByRole('table')).not.toBeInTheDocument();
		await expect.element(page.getByText(LOADING_REPORT)).toBeInTheDocument();
	});

	it('reads the report again for another member, who gets not found', async () => {
		read.mockResolvedValueOnce(sampleResultsFile());
		read.mockRejectedValue(
			new AppError({ kind: 'not_found', status: 404, code: 'not_found', message: 'x', fields: {} })
		);
		await render(ResultsFilePage, { code: 'F-MOCK-0001' });
		await expect.element(page.getByRole('table')).toBeVisible();
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		session.organizers = [MEMBER];
		await expect.element(page.getByText(REPORT_NOT_FOUND)).toBeVisible();
		expect(read).toHaveBeenCalledTimes(2);
	});
});
