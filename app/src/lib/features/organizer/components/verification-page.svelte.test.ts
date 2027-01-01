import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session, type OrganizerMembership } from '#lib/features/auth/index.js';
import * as services from '../services.js';
import {
	ANSWER_INTRO,
	NOT_AN_ADMIN,
	NO_CLUB_TITLE,
	TWO_FACTOR_TITLE,
	applyIntro,
	noClubText
} from '../verification-copy.js';
import YourOrganizers from './your-organizers.svelte';
import VerificationPage from './verification-page.svelte';

vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	getVerificationRequest: vi.fn(),
	checkVerificationRequest: vi.fn(),
	requestVerification: vi.fn(),
	answerVerification: vi.fn(),
	withdrawVerification: vi.fn(),
	closeOrganizer: vi.fn(),
	lookupClub: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));
const { where } = vi.hoisted(() => ({
	where: { route: { id: '' }, params: { code: 'g-qh5d-9vlm' } }
}));
vi.mock('$app/state', () => ({ page: where, navigating: { to: null } }));
const { refreshSession, loadAccountState } = vi.hoisted(() => ({
	refreshSession: vi.fn(),
	loadAccountState: vi.fn()
}));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	refreshSession,
	loadAccountState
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
	question: null,
	form: {
		website: 'https://saltmarsh.example',
		event_links: ['https://saltmarsh.example/events/ladder'],
		events_per_month: 4,
		matches_per_month: 120,
		submission_method: 'csv',
		platform_name: '',
		clubs: ['C-JNPR-4CRT'],
		note: 'A weekly ladder.',
		attests_honest_results: true,
		attests_void_and_unverify: true
	}
};

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [ADMIN];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

const h1 = () => page.getByRole('heading', { level: 1 });
/** The first press warns that no club is named. */
async function sendWithNoClub() {
	const send = page.getByRole('button', { name: 'Send for review' });
	await send.click();
	await expect.element(page.getByText(NO_CLUB_TITLE)).toBeVisible();
	await send.click();
}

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

	const QUESTION = {
		note: 'Can you add a link to a past event?',
		askedAt: '2026-12-04T10:00:00Z',
		answerBy: '2026-12-18T15:00:00Z'
	};
	async function answerForm() {
		mocked.getVerificationRequest.mockResolvedValue({ ...REQUEST, question: QUESTION });
		await render(VerificationPage, { code: CODE });
		await page.getByRole('button', { name: 'Answer by updating the form' }).click();
		await expect.element(h1()).toHaveTextContent('Answer the moderator');
	}

	it('fills in the answer form from the request, with the statements unticked, and sends it', async () => {
		mocked.lookupClub.mockResolvedValue({
			club: 'C-JNPR-4CRT',
			name: 'Juniper Court Club',
			city: 'Brindlequay',
			region: 'North Fen'
		});
		mocked.answerVerification.mockResolvedValue(REQUEST);
		await answerForm();
		await expect.element(page.getByText(ANSWER_INTRO)).toBeVisible();
		await expect
			.element(page.getByLabelText('Website or social page (optional)'))
			.toHaveValue('https://saltmarsh.example');
		await expect.element(page.getByText('Juniper Court Club')).toBeVisible();
		for (const box of page.getByRole('checkbox').all()) {
			await expect.element(box).not.toBeChecked();
		}
		for (const box of page.getByRole('checkbox').all()) await box.click();
		await page.getByRole('button', { name: 'Send answer' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
		expect(mocked.answerVerification).toHaveBeenCalledWith(
			CODE,
			expect.objectContaining({
				event_links: ['https://saltmarsh.example/events/ladder'],
				events_per_month: 4,
				matches_per_month: 120,
				submission_method: 'csv',
				clubs: ['C-JNPR-4CRT'],
				note: 'A weekly ladder.'
			}),
			{}
		);
	});

	it("keeps a club's code in the form when its name can't be looked up, and Cancel goes back", async () => {
		mocked.lookupClub.mockRejectedValue(new Error('offline'));
		await answerForm();
		await expect.element(page.getByRole('button', { name: 'Remove C-JNPR-4CRT' })).toBeVisible();
		await expect.element(page.getByText('C-JNPR-4CRT')).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
	});

	it('warns before it sends a form with no club, and gives the warning focus', async () => {
		mocked.lookupClub.mockResolvedValue(null);
		mocked.answerVerification.mockResolvedValue(REQUEST);
		await answerForm();
		await page.getByRole('button', { name: 'Remove C-JNPR-4CRT' }).click();
		for (const box of page.getByRole('checkbox').all()) await box.click();
		await page.getByRole('button', { name: 'Send answer' }).click();
		const warning = page.getByRole('status').filter({ hasText: NO_CLUB_TITLE });
		await expect.element(warning).toHaveFocus();
		await expect
			.element(warning)
			.toHaveTextContent(`${NO_CLUB_TITLE} ${noClubText('Saltmarsh Open Play', 'Send answer')}`);
		expect(mocked.answerVerification).not.toHaveBeenCalled();
		await page.getByRole('button', { name: 'Send answer' }).click();
		await expect.element(h1()).toHaveTextContent('Verification request');
		expect(mocked.answerVerification).toHaveBeenCalledOnce();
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
		await sendWithNoClub();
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
		await sendWithNoClub();
		await expect.element(h1()).toHaveTextContent('Verification request');
		await expect.element(page.getByText('Saltmarsh Open Play').first()).toBeVisible();
		expect(document.body.textContent).not.toContain(NOT_AN_ADMIN);
	});
});

describe('the close after a withdrawal', () => {
	const OFFER = "Don't need Saltmarsh Open Play any more? You can close it for good.";
	const OTHER = { ...ADMIN, organizer: 'G-TEST-0002', name: 'Fenwick Ladder' };
	const offer = () => page.getByText(OFFER, { exact: true });
	const button = () => page.getByRole('button', { name: 'Close organizer', exact: true });
	const dialog = () => page.getByRole('dialog', { name: 'Close Saltmarsh Open Play?' });
	const inDialog = (name: string) => dialog().getByRole('button', { name, exact: true });

	beforeEach(() => {
		where.route.id = '/organizer/verification/[code]';
		session.clubs = [];
		refreshSession.mockImplementation(async () => ({ status: 'signed_in', email: session.email }));
		mocked.withdrawVerification.mockResolvedValue();
		mocked.closeOrganizer.mockResolvedValue('closed');
	});

	async function withdrawn() {
		mocked.getVerificationRequest.mockResolvedValueOnce(REQUEST).mockResolvedValue(null);
		const screen = await render(VerificationPage, { code: CODE });
		await page.getByRole('button', { name: 'Withdraw request' }).click();
		await page
			.getByRole('alertdialog')
			.getByRole('button', { name: 'Withdraw request', exact: true })
			.click();
		await expect.element(h1()).toHaveTextContent('Apply for verification');
		return screen;
	}
	/** The offer is there, and the form comes after it. */
	async function offered() {
		const screen = await withdrawn();
		await button().click();
		await expect.element(dialog()).toBeVisible();
		return screen;
	}

	it('is not offered on a first application, nor after a reload', async () => {
		mocked.getVerificationRequest.mockResolvedValue(null);
		await render(VerificationPage, { code: CODE });
		await expect.element(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
		expect(offer().elements()).toHaveLength(0);
		expect(button().elements()).toHaveLength(0);
	});

	it('is offered above the form, and nothing is sent before the dialog', async () => {
		await withdrawn();
		await expect.element(offer()).toBeVisible();
		const form = page.getByLabelText('Website or social page (optional)').element();
		expect(
			offer().element().compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await expect.element(h1()).toHaveFocus();
		await button().click();
		await expect.element(inDialog('Cancel')).toHaveFocus();
		await inDialog('Cancel').click();
		await expect.element(button()).toHaveFocus();
		expect(mocked.closeOrganizer).not.toHaveBeenCalled();
	});

	it('goes for another organizer, and does not come back', async () => {
		session.organizers = [ADMIN, OTHER];
		const screen = await withdrawn();
		await expect.element(offer()).toBeVisible();
		await screen.rerender({ code: OTHER.organizer });
		await expect.element(button()).not.toBeInTheDocument();
		await screen.rerender({ code: CODE });
		await expect.element(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
		expect(button().elements()).toHaveLength(0);
	});

	it('goes once a request is open again', async () => {
		await withdrawn();
		mocked.getVerificationRequest.mockResolvedValue(REQUEST);
		mocked.requestVerification.mockResolvedValue();
		await page.getByLabelText('Event listing link 1').fill('https://saltmarsh.example/events');
		await page.getByLabelText('Events a month').fill('4');
		await page.getByLabelText('Matches a month').fill('120');
		await page.getByRole('radio', { name: 'A CSV results file, uploaded here' }).click();
		for (const box of page.getByRole('checkbox').all()) await box.click();
		await sendWithNoClub();
		await expect.element(h1()).toHaveTextContent('Verification request');
		expect(button().elements()).toHaveLength(0);
	});

	it.each([
		[
			'Organize with another organizer left',
			() => (session.organizers = [ADMIN, OTHER]),
			1,
			'/organizer'
		],
		[
			'Organize with a club left',
			() =>
				(session.clubs = [
					{ club: 'C-TEST-0001', name: 'Osier Lane Club', city: 'Fenwater', region: '' }
				]),
			0,
			'/organizer'
		],
		['Home with nothing left', () => {}, 0, '/']
	])('goes to %s, before the membership is dropped', async (_, have, left, to) => {
		have();
		let atLeave = 0;
		vi.mocked(goto).mockImplementation(async (address) => {
			where.route.id = String(address);
			atLeave = session.organizers!.length;
		});
		await offered();
		await inDialog('Close organizer').click();
		await vi.waitFor(() =>
			expect(toast).toHaveBeenLastCalledWith('Saltmarsh Open Play is closed.')
		);
		expect(goto).toHaveBeenCalledExactlyOnceWith(to, { replaceState: true });
		expect(atLeave).toBe(left + 1);
		expect(session.organizers).toHaveLength(left);
		expect(loadAccountState).toHaveBeenCalledOnce();
	});

	it('shows the request that another admin sent, on this page', async () => {
		mocked.closeOrganizer.mockImplementation(async () => {
			session.organizers = [{ ...ADMIN, verification_requested: true }];
			throw new AppError({
				kind: 'conflict',
				status: 409,
				code: 'request_open',
				message: 'Made up.',
				fields: {}
			});
		});
		await offered();
		await inDialog('Close organizer').click();
		mocked.getVerificationRequest.mockResolvedValue(REQUEST);
		await inDialog('See the request').click();
		await expect.element(h1()).toHaveTextContent('Verification request');
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(h1()).toHaveFocus();
		expect(goto).not.toHaveBeenCalled();
	});

	it('puts focus on the title when the offer went with a refusal', async () => {
		mocked.closeOrganizer.mockImplementation(async () => {
			session.organizers = [{ ...ADMIN, verified: true }];
			throw new AppError({
				kind: 'conflict',
				status: 409,
				code: 'already_verified',
				message: 'Made up.',
				fields: {}
			});
		});
		await offered();
		await inDialog('Close organizer').click();
		await inDialog('OK').click();
		await expect.element(h1()).toHaveFocus();
		expect(button().elements()).toHaveLength(0);
	});

	it('is held while a close of the same organizer is out', async () => {
		let answer!: () => void;
		mocked.closeOrganizer.mockReturnValue(
			new Promise((_, reject) => (answer = () => reject(new ReauthCancelled())))
		);
		const list = await render(YourOrganizers);
		await page.getByRole('button', { name: 'Close organizer, Saltmarsh Open Play' }).click();
		await inDialog('Close organizer').click();
		await vi.waitFor(() => expect(mocked.closeOrganizer).toHaveBeenCalledOnce());
		await list.unmount();
		await withdrawn();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'true');
		(button().element() as HTMLElement).click();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(dialog().elements()).toHaveLength(0);
		answer();
		await expect.element(button()).toHaveAttribute('aria-disabled', 'false');
	});
});
