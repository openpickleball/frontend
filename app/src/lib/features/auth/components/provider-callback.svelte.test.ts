/**
 * The page a provider sends the player back to (frontend#765, criteria 3 to 6): one test or more for
 * each row of the plan's table. Made-up data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { AppError } from '#lib/api/index.js';
import {
	endProviderSignup,
	finishProviderSignup,
	pendingProviderEmail
} from '../provider-sign-in.js';
import { bootstrap, checkSignupAge, refreshSession } from '../services.js';
import { session, type SessionState } from '../session.svelte.js';
import ProviderCallback from './provider-callback.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));
vi.mock('../services.js', () => ({
	bootstrap: vi.fn(),
	checkSignupAge: vi.fn(),
	refreshSession: vi.fn()
}));
vi.mock('../provider-sign-in.js', () => ({
	SIGNUP_GONE: 'signup_gone',
	pendingProviderEmail: vi.fn(),
	finishProviderSignup: vi.fn(),
	endProviderSignup: vi.fn()
}));

const NAME = 'Made Up Provider';
const EMAIL = 'tamsin.vale@example.com';
const INVITE = '/organizer/invites/made-up-key';
const inPlace = { replaceState: true };
const NOTHING_TO_FINISH = "There's no sign-in to finish here.";

beforeEach(() => {
	vi.mocked(goto).mockReset().mockResolvedValue(undefined);
	vi.mocked(bootstrap).mockReset().mockResolvedValue(undefined);
	vi.mocked(checkSignupAge).mockReset().mockResolvedValue(undefined);
	vi.mocked(refreshSession).mockReset().mockResolvedValue({ status: 'signed_out' });
	vi.mocked(pendingProviderEmail).mockReset().mockResolvedValue({ email: EMAIL, verified: true });
	vi.mocked(finishProviderSignup).mockReset();
	vi.mocked(endProviderSignup).mockReset().mockResolvedValue(undefined);
	session.reset();
});
afterEach(() => session.reset());

const open = (query: Record<string, string> = {}) =>
	render(ProviderCallback, { search: new URLSearchParams(query) });
const waitingSignup = () =>
	session.apply({ status: 'signed_out', providerSignup: { id: 'made-up', name: NAME } });
const error = (code: string, fields: Record<string, string[]> = {}, message = 'No.') =>
	new AppError({ kind: 'validation', status: 400, code, message, fields });

describe('an error in the address', () => {
	it('offers to sign in again, with next, and never shows the value', async () => {
		session.apply({ status: 'signed_out' });
		const screen = await open({ error: 'made_up_code', error_process: 'login', next: '/matches' });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't finish the sign-in." }))
			.toHaveFocus();
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', '/account/login?next=%2Fmatches');
		expect(document.body.textContent).not.toContain('made_up_code');
	});

	it.each([
		['a connect', 'connect', false],
		['a lost state while signed in', 'login', true]
	])('leads back to Password and security after %s', async (_, process, signedIn) => {
		session.apply(signedIn ? { status: 'signed_in', email: EMAIL } : { status: 'signed_out' });
		const screen = await open({ error: 'unknown', error_process: process });
		await expect
			.element(screen.getByRole('link', { name: 'Password and security' }))
			.toHaveAttribute('href', '/profile/security');
		expect(goto).not.toHaveBeenCalled();
	});

	it('wins over a session that waits for something', async () => {
		waitingSignup();
		const screen = await open({ error: 'cancelled' });
		await expect.element(screen.getByText('You stopped the sign-in.')).toBeVisible();
	});
});

// A return sent twice: the second one ends in `unknown`, and can show before the first has signed in.
// The backend sends that one with no `next`, and with `error=unknown` alone (`_overtaken` in its
// `social_urls.py`) or with `error_process=login`. Other failures can have `next`, which these tests
// check too.
describe('Go to sign in after unknown', () => {
	/** Whether the link's own handler took the last press. The test page itself must never leave. */
	let taken: boolean | null = null;
	const stay = (event: Event) => {
		taken = event.defaultPrevented;
		event.preventDefault();
	};
	beforeEach(() => {
		taken = null;
		window.addEventListener('click', stay);
	});
	afterEach(() => window.removeEventListener('click', stay));

	const TO_LOGIN = ['/account/login?next=%2Fmatches', inPlace];
	const late = (process = 'login', error = 'unknown') => {
		session.apply({ status: 'signed_out' });
		return open({ error, error_process: process, next: '/matches' });
	};
	const press = (screen: Awaited<ReturnType<typeof open>>) =>
		userEvent.click(screen.getByRole('link', { name: 'Go to sign in' }));

	it('goes on to next when the player is signed in by then', async () => {
		vi.mocked(refreshSession).mockImplementation(async () => {
			const state = { status: 'signed_in', email: EMAIL } as const;
			session.apply(state);
			return state;
		});
		await press(await late());
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([['/matches', inPlace]]));
	});

	it.each<[string, SessionState, string]>([
		['Home when signed in by then', { status: 'signed_in', email: EMAIL }, '/'],
		['plain Sign in when still signed out', { status: 'signed_out' }, '/account/login']
	])('goes to %s, for the address the backend sends', async (_, state, to) => {
		session.apply({ status: 'signed_out' });
		vi.mocked(refreshSession).mockImplementation(async () => {
			session.apply(state);
			return state;
		});
		await press(await open({ error: 'unknown' }));
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([[to, inPlace]]));
	});

	it.each([
		['is still signed out', () => Promise.resolve({ status: 'signed_out' } as const)],
		['could not be read', () => Promise.reject(error('server'))]
	])('goes to Sign in with next when the session %s', async (_, read) => {
		vi.mocked(refreshSession).mockImplementation(read);
		await press(await late());
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([TO_LOGIN]));
	});

	it('asks once, and goes nowhere after the player left the page', async () => {
		let answer!: () => void;
		vi.mocked(refreshSession).mockReturnValue(
			new Promise((resolve) => (answer = () => resolve({ status: 'signed_out' })))
		);
		const screen = await late();
		const link = screen.getByRole('link', { name: 'Go to sign in' }).element() as HTMLElement;
		link.click();
		link.click();
		expect(refreshSession).toHaveBeenCalledOnce();
		await screen.unmount();
		answer();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(goto).not.toHaveBeenCalled();
	});

	it('leaves a press for a new tab to the browser', async () => {
		const screen = await late();
		const press = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
		screen.getByRole('link', { name: 'Go to sign in' }).element().dispatchEvent(press);
		expect(taken).toBe(false);
		expect(refreshSession).not.toHaveBeenCalled();
	});

	it('is a plain link after an error that is known', async () => {
		const screen = await late('login', 'cancelled');
		const link = screen.getByRole('link', { name: 'Go to sign in' }).element();
		(link as HTMLElement).click();
		expect(taken).toBe(false);
		expect(refreshSession).not.toHaveBeenCalled();
	});
});

describe('the session', () => {
	it('that could not be read has Try again', async () => {
		vi.mocked(bootstrap).mockImplementation(async () => {
			session.apply({ status: 'signed_in', email: EMAIL });
		});
		const screen = await open({ next: '/matches' });
		await expect.element(screen.getByText("We couldn't check your sign-in.")).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([['/matches', inPlace]]));
	});

	it.each([
		['next', { next: '/matches' }, '/matches'],
		['home', {}, '/'],
		['an invite', { next: INVITE }, INVITE],
		['home for another site', { next: '//elsewhere.example' }, '/']
	])('signed in goes to %s, in place of this page', async (_, query, to) => {
		session.apply({ status: 'signed_in', email: EMAIL });
		await open(query as Record<string, string>);
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([[to, inPlace]]));
	});

	it('that waits for a code goes to Sign in, with next', async () => {
		session.apply({ status: 'pending_mfa', types: ['totp'] });
		await open({ next: '/matches' });
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([['/account/login?next=%2Fmatches', inPlace]])
		);
	});

	it('that waits for the email says so, with no password in the words', async () => {
		session.apply({ status: 'pending_verification' });
		const screen = await open({ next: INVITE });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Check your email' }))
			.toBeVisible();
		await expect.element(screen.getByText(/Sign in the same way again/)).toBeVisible();
		await expect.element(screen.getByText(/Your invite is not lost/)).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', `/account/login?next=${encodeURIComponent(INVITE)}`);
		expect(document.body.textContent).not.toMatch(/password/i);
		expect(screen.getByRole('button', { name: 'Start over' }).elements()).toHaveLength(0);
	});

	// A refused age ends the sign-up on the backend, and a reload then finds nothing at all.
	it('with nothing to go on with says that nothing is left to finish', async () => {
		session.apply({ status: 'signed_out' });
		const screen = await open({ next: '/matches' });
		await expect
			.element(screen.getByRole('heading', { level: 1, name: NOTHING_TO_FINISH }))
			.toHaveFocus();
		await expect
			.element(screen.getByText("It may have ended, or it's already done."))
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', '/account/login?next=%2Fmatches');
		expect(document.body.textContent).not.toMatch(/start again/i);
	});
});

// Found in the live drive: the backend keeps an older sign-in that waits for its email.
it('a new sign-up comes before an email or a code that waited already', async () => {
	const providerSignup = { id: 'made-up', name: NAME };
	const states: SessionState[] = [
		{ status: 'pending_verification', providerSignup },
		{ status: 'pending_mfa', types: ['totp'], providerSignup }
	];
	for (const state of states) {
		session.apply(state);
		const screen = await open();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Finish creating your account' }))
			.toBeVisible();
		await screen.unmount();
	}
	expect(goto).not.toHaveBeenCalled();
});

describe('finishing the sign-up', () => {
	type Screen = Awaited<ReturnType<typeof open>>;

	async function fill(screen: Screen) {
		await userEvent.selectOptions(screen.getByLabelText('Month', { exact: true }), '4');
		await userEvent.fill(screen.getByLabelText('Year', { exact: true }), '1990');
		await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
		await userEvent.click(screen.getByRole('radio', { name: 'Woman' }));
		await userEvent.fill(screen.getByLabelText('First name'), 'Tamsin');
		await userEvent.fill(screen.getByLabelText('Last name'), 'Vale');
		await userEvent.click(screen.getByRole('checkbox', { name: /Terms of Service/ }));
		await userEvent.click(screen.getByRole('checkbox', { name: /Privacy Policy/ }));
	}
	const create = (screen: Screen) =>
		userEvent.click(screen.getByRole('button', { name: 'Create account' }));

	it('suggests only the email, and says that matches are permanent', async () => {
		waitingSignup();
		const screen = await open();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Finish creating your account' }))
			.toBeVisible();
		await expect.element(screen.getByText(new RegExp(`signed in with ${NAME}`))).toBeVisible();
		await expect.element(screen.getByLabelText('Email')).toHaveValue(EMAIL);
		await expect.element(screen.getByLabelText('First name')).toHaveValue('');
		await expect
			.element(
				screen.getByText('Matches are permanent, even if you delete your account.', { exact: true })
			)
			.toBeVisible();
		expect(screen.getByText('Step 2 of 2').elements()).toHaveLength(0);
		expect(screen.getByRole('button', { name: 'Back' }).elements()).toHaveLength(0);
	});

	it('says when the address will need a check by email', async () => {
		waitingSignup();
		const screen = await open();
		const hint = screen.getByText("We'll send you a link to verify this email.");
		await expect.element(screen.getByLabelText('Email')).toHaveValue(EMAIL);
		expect(hint.elements()).toHaveLength(0);
		await userEvent.fill(screen.getByLabelText('Email'), 'other@example.com');
		await expect.element(hint).toBeVisible();
	});

	it('sends the details once, and goes on to next', async () => {
		waitingSignup();
		vi.mocked(finishProviderSignup).mockImplementation(async () => {
			const state = { status: 'signed_in', email: EMAIL } as const;
			session.apply(state);
			return state;
		});
		const screen = await open({ next: '/matches' });
		await fill(screen);
		await create(screen);
		await vi.waitFor(() => expect(vi.mocked(goto).mock.calls).toEqual([['/matches', inPlace]]));
		expect(vi.mocked(finishProviderSignup).mock.calls).toEqual([
			[
				{
					email: EMAIL,
					birth_year: 1990,
					birth_month: 4,
					gender_division: 'womens',
					first_name: 'Tamsin',
					last_name: 'Vale',
					accepted_terms: true,
					accepted_privacy: true
				}
			]
		]);
	});

	it('refuses an age as email sign-up does', async () => {
		waitingSignup();
		const refusal = "We can't create an account with these details.";
		vi.mocked(checkSignupAge).mockRejectedValue(error('signup_refused', {}, refusal));
		const screen = await open();
		await userEvent.selectOptions(screen.getByLabelText('Month', { exact: true }), '4');
		await userEvent.fill(screen.getByLabelText('Year', { exact: true }), '2020');
		await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
		await expect.element(screen.getByText(refusal)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
	});

	it('marks the email the backend refused', async () => {
		waitingSignup();
		vi.mocked(finishProviderSignup).mockRejectedValue(
			error('invalid', { email: ['Enter a valid email address.'] })
		);
		const screen = await open();
		await fill(screen);
		await create(screen);
		await expect.element(screen.getByLabelText('Email')).toHaveFocus();
		await expect.element(screen.getByText('Enter a valid email address.')).toBeVisible();
	});

	it.each([
		['connected_other', 'That account is already connected to an OPEN account.'],
		['signup_gone', NOTHING_TO_FINISH]
	])('ends with words and a way on after %s', async (code, title) => {
		waitingSignup();
		vi.mocked(finishProviderSignup).mockRejectedValue(error(code));
		const screen = await open();
		await fill(screen);
		await create(screen);
		await expect.element(screen.getByRole('heading', { level: 1, name: title })).toHaveFocus();
		await expect.element(screen.getByRole('link', { name: 'Go to sign in' })).toBeVisible();
	});

	it('says so when nothing waits on the backend any more', async () => {
		waitingSignup();
		vi.mocked(pendingProviderEmail).mockResolvedValue(null);
		const screen = await open();
		await expect.element(screen.getByText(NOTHING_TO_FINISH)).toBeVisible();
	});

	it('still works when the suggestion can not be read', async () => {
		waitingSignup();
		vi.mocked(pendingProviderEmail).mockRejectedValue(error('server'));
		const screen = await open();
		await expect.element(screen.getByLabelText('Email')).toHaveValue('');
	});

	it('Use another way ends the sign-up first, then goes to Sign in with next', async () => {
		waitingSignup();
		vi.mocked(endProviderSignup).mockImplementation(async () => {
			session.apply({ status: 'signed_out' });
		});
		const screen = await open({ next: '/matches' });
		await userEvent.click(screen.getByRole('button', { name: 'Use another way to sign in' }));
		await vi.waitFor(() =>
			expect(vi.mocked(goto).mock.calls).toEqual([['/account/login?next=%2Fmatches', inPlace]])
		);
		expect(screen.getByText("We couldn't finish the sign-in.").elements()).toHaveLength(0);
		expect(screen.getByText(NOTHING_TO_FINISH).elements()).toHaveLength(0);
	});

	it('Use another way stays, and says why, when the backend did not answer', async () => {
		waitingSignup();
		vi.mocked(endProviderSignup).mockRejectedValue(
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'No connection.',
				fields: {}
			})
		);
		const screen = await open();
		await userEvent.click(screen.getByRole('button', { name: 'Use another way to sign in' }));
		await expect.element(screen.getByText('No connection.')).toBeVisible();
		expect(goto).not.toHaveBeenCalled();
	});
});
