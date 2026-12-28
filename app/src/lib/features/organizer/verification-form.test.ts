/**
 * The verification form's state: the client checks, the body it sends, the club lookup, and each
 * refusal to its copy. 409s are mapped by operation, since their texts carry no code. Made-up
 * organizers, clubs and links only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ReauthCancelled, session } from '#lib/features/auth/index.js';
import { tooManyRequests } from './copy.js';
import * as services from './services.js';
import {
	CHOOSE_METHOD,
	CLUB_ALREADY_ADDED,
	CLUB_NOT_FOUND,
	CONFIRM_ALL,
	ENTER_LINK,
	ENTER_ONE_LINK,
	ENTER_PLATFORM,
	NO_OPEN_QUESTION,
	SEND_NEEDS_TWO_FACTOR,
	alreadyOpen,
	alreadyVerified,
	enterCount
} from './verification-copy.js';
import { VerificationForm } from './verification-form.svelte.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	lookupClub: vi.fn(),
	requestVerification: vi.fn(),
	answerVerification: vi.fn()
}));
vi.mock('#lib/features/auth/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/auth/index.js')>()),
	loadAccountState: vi.fn(async () => {})
}));
const mocked = vi.mocked(services);

const CODE = 'G-QH5D-9VLM';
const JUNIPER = {
	club: 'C-JNPR-4CRT',
	name: 'Juniper Court Club',
	city: 'Brindlequay',
	region: 'North Fen'
};

function filled(mode: 'apply' | 'answer' = 'apply') {
	const form = new VerificationForm(CODE, 'Saltmarsh Open Play', mode);
	form.website = ' https://saltmarsh.example ';
	form.links = ['https://saltmarsh.example/events/ladder', ' https://saltmarsh.example/events '];
	form.eventsPerMonth = '4';
	form.matchesPerMonth = '0';
	form.method = 'platform';
	form.platformName = ' Brackethub (made up) ';
	form.clubs = [JUNIPER];
	form.note = 'A weekly ladder.';
	for (const key of Object.keys(form.attests) as (keyof typeof form.attests)[]) {
		form.attests[key] = true;
	}
	return form;
}

const refusal = (status: number, fields: Record<string, string[]> = {}, extra = {}) =>
	new AppError({
		kind: status === 422 ? 'validation' : 'conflict',
		status,
		code: 'x',
		message: 'Backend text.',
		fields,
		...extra
	});

beforeEach(() => {
	vi.resetAllMocks();
	session.apply({ status: 'signed_in', email: 'admin@example.com' });
	session.organizers = [
		{
			organizer: CODE,
			name: 'Saltmarsh Open Play',
			role: 'admin',
			verified: false,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});

describe('the client checks', () => {
	it('send nothing, and say what is missing, keyed like the backend fields', async () => {
		const form = new VerificationForm(CODE, 'Saltmarsh Open Play', 'apply');
		expect(await form.submit()).toEqual({ kind: 'invalid' });
		expect(form.errors).toEqual({
			'event_links.0': ENTER_ONE_LINK,
			events_per_month: enterCount(1000),
			matches_per_month: enterCount(100000),
			submission_method: CHOOSE_METHOD,
			attests: CONFIRM_ALL
		});
		expect(form.firstErrorId()).toBe('verification-link-0');
		expect(mocked.requestVerification).not.toHaveBeenCalled();
	});

	it('want https links, whole numbers in range and a platform name', async () => {
		const form = filled();
		form.website = 'http://saltmarsh.example';
		form.links = ['https://ok.example', 'not a link'];
		form.eventsPerMonth = '1001';
		form.matchesPerMonth = '1.5';
		form.platformName = '  ';
		await form.submit();
		expect(form.errors).toEqual({
			website: ENTER_LINK,
			'event_links.1': ENTER_LINK,
			events_per_month: enterCount(1000),
			matches_per_month: enterCount(100000),
			platform_name: ENTER_PLATFORM
		});
	});

	it('keep a link to five and a club list to its codes', () => {
		const form = new VerificationForm(CODE, 'Saltmarsh Open Play', 'apply');
		for (let i = 0; i < 9; i++) form.addLink();
		expect(form.links).toHaveLength(5);
		form.removeLink(4);
		expect(form.links).toHaveLength(4);
	});
});

describe('sending', () => {
	it('sends every field, trimmed, and says it was sent', async () => {
		mocked.requestVerification.mockResolvedValue();
		const form = filled();
		expect(await form.submit()).toEqual({ kind: 'sent', request: null });
		expect(mocked.requestVerification).toHaveBeenCalledWith(
			CODE,
			{
				website: 'https://saltmarsh.example',
				event_links: [
					'https://saltmarsh.example/events/ladder',
					'https://saltmarsh.example/events'
				],
				events_per_month: 4,
				matches_per_month: 0,
				submission_method: 'platform',
				platform_name: 'Brackethub (made up)',
				clubs: ['C-JNPR-4CRT'],
				note: 'A weekly ladder.',
				attests_honest_results: true,
				attests_no_players_under_13: true,
				attests_void_and_unverify: true
			},
			{}
		);
	});

	it('sends no platform name for another method, and no website when empty', async () => {
		mocked.requestVerification.mockResolvedValue();
		const form = filled();
		form.method = 'csv';
		form.website = '';
		await form.submit();
		const body = mocked.requestVerification.mock.calls[0][1];
		expect(body.platform_name).toBe('');
		expect(body).not.toHaveProperty('website');
	});

	it('answers with the same form, through the update', async () => {
		const request = { organizer: CODE } as services.VerificationRequest;
		mocked.answerVerification.mockResolvedValue(request);
		const outcome = await filled('answer').submit();
		expect(outcome).toEqual({ kind: 'sent', request });
		expect(mocked.requestVerification).not.toHaveBeenCalled();
	});

	it('is a no-op when the two-factor prompt is cancelled, and when another account signed in', async () => {
		mocked.requestVerification.mockRejectedValueOnce(new ReauthCancelled());
		const form = filled();
		expect(await form.submit()).toEqual({ kind: 'cancelled' });
		expect(form.formError).toBeNull();
		mocked.requestVerification.mockRejectedValueOnce(new services.AccountChanged());
		expect(await form.submit()).toEqual({ kind: 'dropped' });
		expect(form.formError).toBeNull();
	});

	it('does not send twice at once', async () => {
		let finish = () => {};
		mocked.requestVerification.mockReturnValue(new Promise((done) => (finish = () => done())));
		const form = filled();
		const first = form.submit();
		expect(await form.submit()).toEqual({ kind: 'busy' });
		finish();
		await first;
		expect(mocked.requestVerification).toHaveBeenCalledTimes(1);
	});
});

describe('a refused send', () => {
	it('409 on apply: an open request, with a link to it', async () => {
		mocked.requestVerification.mockRejectedValue(refusal(409));
		const form = filled();
		expect(await form.submit()).toEqual({ kind: 'failed' });
		expect(form.formError).toEqual({
			message: alreadyOpen('Saltmarsh Open Play'),
			link: 'request'
		});
	});

	it('409 on apply: already verified, once the memberships say so', async () => {
		mocked.requestVerification.mockRejectedValue(refusal(409));
		session.organizers = [{ ...session.organizers![0], verified: true }];
		const form = filled();
		await form.submit();
		expect(form.formError).toEqual({ message: alreadyVerified('Saltmarsh Open Play') });
	});

	it.each([404, 409])('%i on an answer: no open question', async (status) => {
		mocked.answerVerification.mockRejectedValue(refusal(status));
		const form = filled('answer');
		await form.submit();
		expect(form.formError).toMatchObject({ message: NO_OPEN_QUESTION, link: 'request' });
	});

	it('429 says how long to wait', async () => {
		mocked.requestVerification.mockRejectedValue(refusal(429, {}, { retryAfter: 1800 }));
		const form = filled();
		await form.submit();
		expect(form.formError?.message).toBe(
			"You can't send another request right now. There is a limit on how many verification requests each organizer and each account can send a day. Try again in 30 minutes."
		);
		expect(form.formError?.message).not.toMatch(/\d requests/);
	});

	it('429 on an answer keeps the general wording', async () => {
		mocked.answerVerification.mockRejectedValue(refusal(429, {}, { retryAfter: 1800 }));
		const form = filled('answer');
		await form.submit();
		expect(form.formError?.message).toBe(tooManyRequests('in 30 minutes'));
	});

	it('403 mfa_required asks for two-factor, with a link when it is off', async () => {
		mocked.requestVerification.mockRejectedValue(
			new AppError({
				kind: 'forbidden',
				status: 403,
				code: 'mfa_required',
				message: 'x',
				fields: {}
			})
		);
		session.mfaEnrolled = false;
		const form = filled();
		await form.submit();
		expect(form.formError).toEqual({ message: SEND_NEEDS_TWO_FACTOR, link: 'two-factor' });
	});

	it('403 agreements_required points to the notice, not to the admin role', async () => {
		const held = new AppError({
			kind: 'forbidden',
			status: 403,
			code: 'agreements_required',
			message: 'Accept the updated terms at the top of the page, then try again.',
			fields: {}
		});
		mocked.requestVerification.mockRejectedValue(held);
		const form = filled();
		await form.submit();
		expect(form.formError).toEqual({ message: held.message });
	});

	it('422 puts each message on its field, and an attestation on the confirmations', async () => {
		mocked.requestVerification.mockRejectedValue(
			refusal(422, {
				'body.event_links.1': ['Bad link.'],
				'body.attests_honest_results': ['Confirm this.'],
				'body.platform_name': ['Name it.'],
				'body.clubs': ['Unknown club.']
			})
		);
		const form = filled();
		await form.submit();
		expect(form.errors).toEqual({
			'event_links.1': 'Bad link.',
			attests: CONFIRM_ALL,
			platform_name: 'Name it.',
			clubs: 'Unknown club.'
		});
		expect(form.formError).toBeNull();
	});
});

describe('the club list', () => {
	it('adds a club by its code with its name, once', async () => {
		mocked.lookupClub.mockResolvedValue(JUNIPER);
		const form = new VerificationForm(CODE, 'Saltmarsh Open Play', 'apply');
		form.clubCode = ' c-jnpr-4crt ';
		expect(await form.addClub()).toBe(true);
		expect(mocked.lookupClub).toHaveBeenCalledWith('c-jnpr-4crt', {});
		expect(form.clubs).toEqual([JUNIPER]);
		expect(form.clubCode).toBe('');
		form.clubCode = 'C-JNPR-4CRT';
		expect(await form.addClub()).toBe(false);
		expect(form.clubError).toBe(CLUB_ALREADY_ADDED);
		form.removeClub(JUNIPER.club);
		expect(form.clubs).toEqual([]);
	});

	it('does not add an unknown club', async () => {
		mocked.lookupClub.mockResolvedValue(null);
		const form = new VerificationForm(CODE, 'Saltmarsh Open Play', 'apply');
		form.clubCode = 'C-ZZZZ-0000';
		expect(await form.addClub()).toBe(false);
		expect(form.clubError).toBe(CLUB_NOT_FOUND);
		expect(form.clubs).toEqual([]);
	});
});
