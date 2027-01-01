import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import * as services from '../services.js';
import {
	CHECKS_RUNNING,
	CHECKS_SLOW,
	COPY_VALUE,
	WITHDRAW,
	WITHDRAW_FAILED,
	WITHDRAW_GONE,
	WITHDRAW_QUESTION
} from '../verification-copy.js';
import VerificationRequestView from './verification-request.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	checkVerificationRequest: vi.fn(),
	getVerificationRequest: vi.fn(),
	withdrawVerification: vi.fn()
}));
vi.mock('../verification-timing.js', () => ({ RECHECK_DELAY_MS: 0, RECHECK_READS: 3 }));
const mocked = vi.mocked(services);

const REQUEST: services.VerificationRequest = {
	organizer: 'G-WN3P-8TQX',
	createdAt: '2026-12-03T10:00:00Z',
	domainCheck: 'failed',
	domainCheckedAt: '2026-12-04T09:12:00Z',
	listingCheck: 'passed',
	listingsCheckedAt: '2026-12-04T09:12:00Z',
	dnsRecordName: '_open-verification',
	expectedValue: 'open-verification=8fQ2xL7vNc3RkT9wYp4HbZ',
	wellKnownPath: '/.well-known/open-verification.txt',
	question: null,
	form: {
		website: '',
		event_links: ['https://saltmarsh.example/events'],
		events_per_month: 4,
		matches_per_month: 120,
		submission_method: 'csv',
		platform_name: '',
		clubs: [],
		note: '',
		attests_honest_results: true,
		attests_void_and_unverify: true
	}
};
const NOT_RUN: services.VerificationRequest = {
	...REQUEST,
	domainCheck: 'not_run',
	domainCheckedAt: null,
	listingCheck: 'not_run',
	listingsCheckedAt: null
};

const onwithdrawn = vi.fn();
const onsettled = vi.fn();
const onmfarequired = vi.fn();

function show(request = REQUEST, onupdate: (next: services.VerificationRequest) => void = vi.fn()) {
	return render(VerificationRequestView, {
		organizer: request.organizer,
		request,
		onupdate,
		name: 'Saltmarsh Open Play',
		onanswer: vi.fn(),
		onwithdrawn,
		onsettled,
		onmfarequired
	});
}

beforeEach(() => vi.resetAllMocks());

describe('VerificationRequestView', () => {
	it('shows each check by name and state, and the value to publish', async () => {
		await show();
		const checks = page.getByRole('list', { name: 'Checks' });
		await expect.element(checks.getByText('Website domain')).toBeVisible();
		await expect.element(checks.getByText('Not found')).toBeVisible();
		await expect.element(checks.getByText('Passed')).toBeVisible();
		await expect.element(page.getByText(REQUEST.expectedValue)).toBeVisible();
		await expect.element(page.getByText(REQUEST.wellKnownPath)).toBeVisible();
		await expect.element(page.getByRole('button', { name: COPY_VALUE })).toBeVisible();
	});

	it('says an unchecked request is not checked yet, and promises nothing', async () => {
		mocked.getVerificationRequest.mockResolvedValue(NOT_RUN);
		const { container } = await show(NOT_RUN);
		expect(container.textContent).toContain('Not checked yet');
		expect(container.textContent).not.toMatch(
			/will be verified|guarantee|nothing here is checked/i
		);
	});

	it('shows a moderator question with its answer-by date, and opens the answer form', async () => {
		const onanswer = vi.fn();
		await render(VerificationRequestView, {
			organizer: REQUEST.organizer,
			request: {
				...REQUEST,
				question: {
					note: 'Can you add a link to a past event?',
					askedAt: '2026-12-04T10:00:00Z',
					answerBy: '2026-12-18T15:00:00Z'
				}
			},
			onupdate: vi.fn(),
			name: 'Saltmarsh Open Play',
			onwithdrawn,
			onsettled,
			onmfarequired,
			onanswer
		});
		await expect.element(page.getByText('A moderator asked a question')).toBeVisible();
		await expect.element(page.getByText('Can you add a link to a past event?')).toBeVisible();
		await expect.element(page.getByText(/Answer by .*December 2026/)).toBeVisible();
		await page.getByRole('button', { name: 'Answer by updating the form' }).click();
		expect(onanswer).toHaveBeenCalled();
	});

	it('Check again starts the checks, then reads until the listing check has a new time', async () => {
		const updates: services.VerificationRequest[] = [];
		const later = { ...REQUEST, listingsCheckedAt: '2026-12-04T09:20:00Z' };
		mocked.checkVerificationRequest.mockResolvedValue(NOT_RUN);
		mocked.getVerificationRequest.mockResolvedValueOnce(NOT_RUN).mockResolvedValueOnce(later);
		await show(REQUEST, (next) => updates.push(next));
		await page.getByRole('button', { name: 'Check again' }).click();
		await vi.waitFor(() => expect(updates).toEqual([NOT_RUN, NOT_RUN, later]));
		expect(mocked.checkVerificationRequest).toHaveBeenCalledWith('G-WN3P-8TQX');
		await expect.element(page.getByText(CHECKS_RUNNING)).not.toBeInTheDocument();
	});

	it('says so when the checks have not finished after a few reads', async () => {
		mocked.checkVerificationRequest.mockResolvedValue(NOT_RUN);
		mocked.getVerificationRequest.mockResolvedValue(NOT_RUN);
		await show(REQUEST);
		await page.getByRole('button', { name: 'Check again' }).click();
		await expect.element(page.getByText(CHECKS_SLOW)).toBeVisible();
		expect(mocked.getVerificationRequest).toHaveBeenCalledTimes(3);
	});

	it('shows the wait time for a 429', async () => {
		mocked.checkVerificationRequest.mockRejectedValue(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'throttled',
				message: 'x',
				fields: {},
				retryAfter: 1800
			})
		);
		await show();
		await page.getByRole('button', { name: 'Check again' }).click();
		await expect
			.element(
				page.getByText(
					'The checks can run only a few times an hour for each organizer and each account. Try again in 30 minutes.',
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(mocked.getVerificationRequest).not.toHaveBeenCalled();
	});

	describe('withdrawing', () => {
		const QUESTION = {
			note: 'Can you add a link to a past event?',
			askedAt: '2026-12-04T10:00:00Z',
			answerBy: '2026-12-18T15:00:00Z'
		};

		it('asks first, then withdraws and tells the page', async () => {
			mocked.withdrawVerification.mockResolvedValue();
			await show();
			await page.getByRole('button', { name: WITHDRAW }).click();
			const dialog = page.getByRole('alertdialog');
			await expect
				.element(
					dialog.getByText(
						'Moderators will stop reviewing it. OPEN keeps the closed request. The organizer stays in Your organizers, and nothing else about it changes.',
						{ exact: true }
					)
				)
				.toBeVisible();
			await expect.element(dialog.getByText(WITHDRAW_QUESTION)).not.toBeInTheDocument();
			expect(mocked.withdrawVerification).not.toHaveBeenCalled();
			await dialog.getByRole('button', { name: WITHDRAW }).click();
			await vi.waitFor(() => expect(onwithdrawn).toHaveBeenCalled());
			expect(mocked.withdrawVerification).toHaveBeenCalledWith(REQUEST.organizer);
		});

		it('says an open question needs no answer', async () => {
			await show({ ...REQUEST, question: QUESTION });
			await page.getByRole('button', { name: WITHDRAW }).click();
			await expect.element(page.getByText(WITHDRAW_QUESTION)).toBeVisible();
		});

		it('says the request is not open on a 404 and reads it again on close', async () => {
			mocked.withdrawVerification.mockRejectedValue(
				new AppError({
					kind: 'not_found',
					status: 404,
					code: 'not_found',
					message: 'x',
					fields: {}
				})
			);
			await show();
			await page.getByRole('button', { name: WITHDRAW }).click();
			await page.getByRole('alertdialog').getByRole('button', { name: WITHDRAW }).click();
			await expect.element(page.getByText(WITHDRAW_GONE, { exact: false })).toBeVisible();
			expect(onwithdrawn).not.toHaveBeenCalled();
			await page.getByRole('alertdialog').getByRole('button', { name: 'Close' }).click();
			await vi.waitFor(() => expect(onsettled).toHaveBeenCalled());
		});

		it('keeps the dialog open with the text on another failure', async () => {
			mocked.withdrawVerification.mockRejectedValue(
				new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
			);
			await show();
			await page.getByRole('button', { name: WITHDRAW }).click();
			await page.getByRole('alertdialog').getByRole('button', { name: WITHDRAW }).click();
			await expect.element(page.getByText(WITHDRAW_FAILED)).toBeVisible();
			expect(onwithdrawn).not.toHaveBeenCalled();
		});

		it('sends the page to the two-factor prompt on mfa_required', async () => {
			mocked.withdrawVerification.mockRejectedValue(
				new AppError({
					kind: 'forbidden',
					status: 403,
					code: 'mfa_required',
					message: 'x',
					fields: {}
				})
			);
			await show();
			await page.getByRole('button', { name: WITHDRAW }).click();
			await page.getByRole('alertdialog').getByRole('button', { name: WITHDRAW }).click();
			await vi.waitFor(() => expect(onmfarequired).toHaveBeenCalled());
		});
	});
});
