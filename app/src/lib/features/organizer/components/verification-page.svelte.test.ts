import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import { ANSWER_INTRO, NOT_AN_ADMIN, TWO_FACTOR_TITLE, applyIntro } from '../verification-copy.js';
import VerificationPage from './verification-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getVerificationRequest: vi.fn(),
	checkVerificationRequest: vi.fn(),
	requestVerification: vi.fn(),
	lookupClub: vi.fn()
}));
vi.mock('../verification-timing.js', () => ({ RECHECK_DELAY_MS: 0, RECHECK_READS: 1 }));
const mocked = vi.mocked(services);

const CODE = 'G-QH5D-9VLM';
const ADMIN: OrganizerMembership = {
	organizer: CODE,
	name: 'Saltmarsh Open Play',
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const REQUEST: services.VerificationRequest = {
	organizer: CODE,
	createdAt: '2026-12-03T10:00:00Z',
	domainCheck: 'failed',
	domainCheckedAt: '2026-12-04T09:12:00Z',
	listingCheck: 'passed',
	listingsCheckedAt: '2026-12-04T09:12:00Z',
	dnsRecordName: '_open-verification',
	expectedValue: 'open-verification=8fQ2xL7vNc3RkT9wYp4HbZ',
	wellKnownPath: '/.well-known/open-verification.txt',
	question: null
};

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [ADMIN];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

const h1 = () => page.getByRole('heading', { level: 1 });

describe('VerificationPage', () => {
	it('shows the application form when no request is open, with the honest intro', async () => {
		mocked.getVerificationRequest.mockResolvedValue(null);
		await render(VerificationPage, { code: CODE });
		await expect.element(h1()).toHaveTextContent('Apply for verification');
		for (const paragraph of applyIntro('Saltmarsh Open Play')) {
			await expect.element(page.getByText(paragraph)).toBeVisible();
		}
		await expect.element(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
		expect(document.body.textContent).not.toContain('Nothing here is checked automatically');
		// Every field of the form has a label.
		for (const label of [
			'Website or social page (optional)',
			'Event listing link 1',
			'Events a month',
			'Matches a month',
			'Club code',
			'Note for the moderator (optional)'
		]) {
			await expect.element(page.getByLabelText(label)).toBeVisible();
		}
		expect(mocked.getVerificationRequest).toHaveBeenCalledWith(CODE);
	});

	it('shows the request and its status when one is open', async () => {
		mocked.getVerificationRequest.mockResolvedValue(REQUEST);
		await render(VerificationPage, { code: CODE });
		await expect.element(h1()).toHaveTextContent('Verification request');
		await expect.element(page.getByText('Waiting for review')).toBeVisible();
		await expect
			.element(page.getByText('There is no set time for a decision.', { exact: false }))
			.toBeVisible();
	});

	it('opens the answer form from a question, with every field empty, and Cancel goes back', async () => {
		mocked.getVerificationRequest.mockResolvedValue({
			...REQUEST,
			question: {
				note: 'Can you add a link to a past event?',
				askedAt: '2026-12-04T10:00:00Z',
				answerBy: '2026-12-18T15:00:00Z'
			}
		});
		await render(VerificationPage, { code: CODE });
		await page.getByRole('button', { name: 'Answer by updating the form' }).click();
		await expect.element(h1()).toHaveTextContent('Answer the moderator');
		await expect.element(page.getByText(ANSWER_INTRO)).toBeVisible();
		await expect.element(page.getByLabelText('Website or social page (optional)')).toHaveValue('');
		await expect.element(page.getByRole('button', { name: 'Send answer' })).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
	});

	it('asks an admin without two-factor to set it up, and reads nothing', async () => {
		session.mfaEnrolled = false;
		await render(VerificationPage, { code: CODE });
		await expect.element(page.getByText(TWO_FACTOR_TITLE)).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: 'Send for review' }))
			.not.toBeInTheDocument();
		expect(mocked.getVerificationRequest).not.toHaveBeenCalled();
	});

	it('tells a match manager that only an admin may apply, and reads nothing', async () => {
		session.organizers = [{ ...ADMIN, role: 'match_manager' }];
		await render(VerificationPage, { code: CODE });
		await expect.element(page.getByText(NOT_AN_ADMIN)).toBeVisible();
		expect(mocked.getVerificationRequest).not.toHaveBeenCalled();
	});

	it('shows an error with Try again when the request cannot be read', async () => {
		mocked.getVerificationRequest.mockRejectedValueOnce(new Error('offline'));
		mocked.getVerificationRequest.mockResolvedValueOnce(null);
		await render(VerificationPage, { code: CODE });
		await expect
			.element(page.getByText("We couldn't load this verification request."))
			.toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(h1()).toHaveTextContent('Apply for verification');
	});

	it('goes to the request after the form is sent', async () => {
		mocked.getVerificationRequest.mockResolvedValueOnce(null).mockResolvedValue(REQUEST);
		mocked.requestVerification.mockResolvedValue();
		mocked.lookupClub.mockResolvedValue(null);
		await render(VerificationPage, { code: CODE });
		await page.getByLabelText('Event listing link 1').fill('https://saltmarsh.example/events');
		await page.getByLabelText('Events a month').fill('4');
		await page.getByLabelText('Matches a month').fill('120');
		await page.getByRole('radio', { name: 'A CSV results file, uploaded here' }).click();
		for (const box of page.getByRole('checkbox').all()) await box.click();
		await page.getByRole('button', { name: 'Send for review' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
		expect(mocked.requestVerification).toHaveBeenCalledWith(
			CODE,
			expect.objectContaining({
				event_links: ['https://saltmarsh.example/events'],
				submission_method: 'csv',
				platform_name: ''
			}),
			{}
		);
	});

	it('keeps the page when the memberships read fails after the request is sent', async () => {
		mocked.getVerificationRequest.mockResolvedValueOnce(null).mockResolvedValue(REQUEST);
		mocked.lookupClub.mockResolvedValue(null);
		// What a failed `loadAccountState` leaves: no memberships, and the failure flag.
		mocked.requestVerification.mockImplementation(async () => {
			session.organizers = [];
			session.organizersFailed = true;
		});
		await render(VerificationPage, { code: CODE });
		await page.getByLabelText('Event listing link 1').fill('https://saltmarsh.example/events');
		await page.getByLabelText('Events a month').fill('4');
		await page.getByLabelText('Matches a month').fill('120');
		await page.getByRole('radio', { name: 'A CSV results file, uploaded here' }).click();
		for (const box of page.getByRole('checkbox').all()) await box.click();
		await page.getByRole('button', { name: 'Send for review' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
		await expect.element(page.getByText('Saltmarsh Open Play').first()).toBeVisible();
		expect(document.body.textContent).not.toContain(NOT_AN_ADMIN);
	});
});
