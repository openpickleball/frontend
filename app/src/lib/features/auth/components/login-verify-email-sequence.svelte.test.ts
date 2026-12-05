import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { SessionState } from '../session.svelte.js';
import { session } from '../session.svelte.js';
import { cancelMfa, login } from '../services.js';
import LoginForm from './login-form.svelte';

// The service has its own tests against the mock API. Here it is a stand-in that does what the
// real one does: the store changes before `login` resolves.
vi.mock('../services.js', () => ({
	login: vi.fn(),
	authenticateMfa: vi.fn(),
	cancelMfa: vi.fn()
}));
const mockedLogin = vi.mocked(login);
const mockedCancel = vi.mocked(cancelMfa);

const FIRST = "Your email isn't verified yet";
const AGAIN = "Your email still isn't verified";
const PLAIN = 'Check your email';
const A = 'first.made.up.player@example.com';
const B = 'second.made.up.player@example.com';
const TWO_FACTOR = 'made.up.twofactor@example.com';

function backend() {
	mockedLogin.mockImplementation(async ({ email }) => {
		if (email === TWO_FACTOR) {
			const state: SessionState = { status: 'pending_mfa', types: ['totp'] };
			session.apply(state);
			return state;
		}
		session.apply({ status: 'pending_verification' }, email);
		return { status: 'pending_verification' };
	});
	mockedCancel.mockImplementation(async () => {
		session.apply({ status: 'signed_out' });
	});
}

beforeEach(() => {
	session.apply({ status: 'signed_out' });
});

afterEach(() => {
	mockedLogin.mockReset();
	mockedCancel.mockReset();
	session.reset();
});

type Screen = Awaited<ReturnType<typeof render>>;

async function signIn(screen: Screen, email: string, password = 'a-password') {
	await screen.getByLabelText('Email', { exact: true }).fill(email);
	await screen.getByLabelText('Password', { exact: true }).fill(password);
	await screen.getByRole('button', { name: 'Sign in' }).click();
}

describe('LoginForm, attempts in a row for one address', () => {
	it('treats a pending attempt for another address as a first attempt', async () => {
		backend();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();

		await signIn(screen, B);
		const notice = screen.getByRole('status', { name: FIRST });
		await expect.element(notice).toBeVisible();
		await expect.element(notice.getByText(B)).toBeVisible();
		await expect.element(screen.getByText(AGAIN)).not.toBeInTheDocument();
	});

	it('compares the address in canonical form', async () => {
		backend();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();

		await signIn(screen, `  ${A.toUpperCase()} `);
		await expect.element(screen.getByRole('status', { name: AGAIN })).toBeVisible();
	});

	it('starts counting again after a two-factor sign-in in between', async () => {
		backend();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();

		await signIn(screen, TWO_FACTOR);
		await screen.getByRole('button', { name: 'Start over' }).click();
		await expect.element(screen.getByLabelText('Email', { exact: true })).toBeVisible();

		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await expect.element(screen.getByText(AGAIN)).not.toBeInTheDocument();
	});

	it('starts counting again after a signed-in result', async () => {
		backend();
		const onsuccess = vi.fn();
		const screen = await render(LoginForm, { onsuccess });
		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();

		mockedLogin.mockImplementationOnce(async ({ email }) => {
			session.apply({ status: 'signed_in', email });
			return { status: 'signed_in', email };
		});
		await signIn(screen, B);
		await vi.waitFor(() => expect(onsuccess).toHaveBeenCalledOnce());
		// Signed out again on this page, as after a session that ended.
		session.apply({ status: 'signed_out' });

		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await expect.element(screen.getByText(AGAIN)).not.toBeInTheDocument();
	});

	it('goes back to check your email when the next submit fails the form check', async () => {
		backend();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await signIn(screen, A);
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();

		await signIn(screen, A, '');
		await expect
			.element(screen.getByLabelText('Password', { exact: true }))
			.toHaveAttribute('aria-invalid', 'true');
		await expect.element(screen.getByRole('status', { name: PLAIN })).toBeVisible();
		await expect.element(screen.getByText(FIRST)).not.toBeInTheDocument();
		expect(mockedLogin).toHaveBeenCalledOnce();
	});
});

describe('LoginForm, what a pending attempt draws', () => {
	it('never draws the "we sent a link" notice during an attempt that ends pending', async () => {
		backend();
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await screen.getByLabelText('Email', { exact: true }).fill(A);
		await screen.getByLabelText('Password', { exact: true }).fill('a-password');

		const drawn: string[] = [];
		const record = (records: MutationRecord[]) => {
			for (const change of records) {
				for (const node of change.addedNodes) {
					if (!(node instanceof Element)) continue;
					const alerts = node.matches('[data-slot="alert"]')
						? [node]
						: [...node.querySelectorAll('[data-slot="alert"]')];
					for (const alert of alerts) drawn.push(alert.textContent ?? '');
				}
				// Text changed inside a notice that was already there counts too.
				const target =
					change.target instanceof Element ? change.target : change.target.parentElement;
				const alert = target?.closest('[data-slot="alert"]');
				if (alert && change.type !== 'attributes') drawn.push(alert.textContent ?? '');
			}
		};
		const observer = new MutationObserver(record);
		observer.observe(document.body, { childList: true, subtree: true, characterData: true });
		await screen.getByRole('button', { name: 'Sign in' }).click();
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		record(observer.takeRecords());
		observer.disconnect();

		expect(drawn.length).toBeGreaterThan(0);
		expect(drawn.filter((text) => /We sent a link/.test(text))).toEqual([]);
	});

	it('keeps the notice text steady while an attempt for another address is waiting', async () => {
		session.apply({ status: 'pending_verification' }, A);
		let finish: () => void = () => {};
		mockedLogin.mockImplementation(async ({ email }) => {
			session.apply({ status: 'pending_verification' }, email);
			await new Promise<void>((resolve) => (finish = resolve));
			return { status: 'pending_verification' };
		});
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await expect.element(screen.getByRole('status', { name: PLAIN })).toBeVisible();
		await signIn(screen, B);
		await vi.waitFor(() => expect(mockedLogin).toHaveBeenCalledOnce());

		// The store already says B, but the attempt has not ended: nothing claims a link went to B.
		await expect
			.element(screen.getByRole('status', { name: PLAIN }))
			.not.toMatchTextContent(new RegExp(`We sent a link to\\s*${B}`));
		finish();
		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
	});
});

describe('LoginForm, focus after a pending attempt', () => {
	it('leaves focus where the player moved it while the sign-in was waiting', async () => {
		let finish: () => void = () => {};
		mockedLogin.mockImplementation(async ({ email }) => {
			await new Promise<void>((resolve) => (finish = resolve));
			session.apply({ status: 'pending_verification' }, email);
			return { status: 'pending_verification' };
		});
		const screen = await render(LoginForm, { onsuccess: vi.fn() });
		await signIn(screen, A);
		await vi.waitFor(() => expect(mockedLogin).toHaveBeenCalledOnce());

		const email = screen.getByLabelText('Email', { exact: true });
		(email.element() as HTMLInputElement).focus();
		finish();

		await expect.element(screen.getByRole('status', { name: FIRST })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(document.activeElement).toBe(email.element());
	});
});
