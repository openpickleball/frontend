/** The provider buttons on Sign in and Create account (frontend#765). Made-up data only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { PlaceSearch } from '#lib/features/places/index.js';
import { AppError } from '#lib/api/index.js';
import { offeredProviders, startRoundTrip } from '../provider-sign-in.js';
import { login } from '../services.js';
import { session } from '../session.svelte.js';
import LoginForm from './login-form.svelte';
import ProviderButtons from './provider-buttons.svelte';
import SignupForm from './signup-form.svelte';

vi.mock('../provider-sign-in.js', () => ({ offeredProviders: vi.fn(), startRoundTrip: vi.fn() }));
vi.mock('../services.js', () => ({ login: vi.fn(), loginWithPasskey: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const ONE = [{ id: 'made-up', name: 'Made Up Provider' }];
const NAME = 'Continue with Made Up Provider';

beforeEach(() => {
	session.apply({ status: 'signed_out' });
	vi.mocked(offeredProviders).mockReset().mockResolvedValue(ONE);
	vi.mocked(startRoundTrip).mockReset().mockResolvedValue(undefined);
	vi.mocked(login).mockReset();
});
afterEach(() => {
	vi.useRealTimers();
	session.reset();
});

const comeBack = (persisted: boolean) =>
	window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));

describe('ProviderButtons', () => {
	it.each([
		['none is offered', () => Promise.resolve([])],
		['the config can not be read', () => Promise.reject(new Error('down'))]
	])('shows nothing when %s', async (_, read) => {
		vi.mocked(offeredProviders).mockImplementation(read);
		const screen = await render(ProviderButtons, { next: null });
		await vi.waitFor(() => expect(offeredProviders).toHaveBeenCalledOnce());
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(screen.container.textContent?.trim()).toBe('');
	});

	it('starts once, with next, and holds until the page comes back', async () => {
		const screen = await render(ProviderButtons, { next: '/matches' });
		const button = screen.getByRole('button', { name: NAME });
		await expect.element(button).toBeVisible();
		(button.element() as HTMLElement).click();
		(button.element() as HTMLElement).click();
		const waiting = screen.getByRole('button', { name: 'Opening Made Up Provider…' });
		await expect.element(waiting).toHaveAttribute('aria-disabled', 'true');
		expect(vi.mocked(startRoundTrip).mock.calls).toEqual([
			['made-up', expect.objectContaining({ process: 'login', next: '/matches' })]
		]);
		comeBack(false);
		await expect.element(waiting).toBeVisible();
		comeBack(true);
		await expect.element(button).toHaveAttribute('aria-disabled', 'false');
	});

	it('works again after 5 seconds on the same page', async () => {
		const screen = await render(ProviderButtons, { next: null });
		const button = screen.getByRole('button', { name: NAME });
		await expect.element(button).toBeVisible();
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		(button.element() as HTMLElement).click();
		await vi.advanceTimersByTimeAsync(4_900);
		expect(button.elements()).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(200);
		expect(button.elements()).toHaveLength(1);
	});

	it('says why when it could not start, and works again', async () => {
		vi.mocked(startRoundTrip).mockRejectedValue(
			new AppError({
				kind: 'network',
				status: null,
				code: 'network',
				message: 'No connection.',
				fields: {}
			})
		);
		const screen = await render(ProviderButtons, { next: null });
		await screen.getByRole('button', { name: NAME }).click();
		await expect.element(screen.getByText('No connection.')).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: NAME }))
			.toHaveAttribute('aria-disabled', 'false');
	});

	it('no longer wants to leave once it is gone', async () => {
		const screen = await render(ProviderButtons, { next: null });
		await screen.getByRole('button', { name: NAME }).click();
		const { wanted } = vi.mocked(startRoundTrip).mock.calls[0][1];
		expect(wanted?.()).toBe(true);
		await screen.unmount();
		expect(wanted?.()).toBe(false);
	});

	it('does nothing while another way to sign in is out', async () => {
		const screen = await render(ProviderButtons, { next: null, blocked: true });
		const button = screen.getByRole('button', { name: NAME });
		await expect.element(button).toHaveAttribute('aria-disabled', 'true');
		(button.element() as HTMLElement).click();
		expect(startRoundTrip).not.toHaveBeenCalled();
	});
});

describe('the pages with a button', () => {
	it('Sign in has it below its own, and holds the password while it leaves', async () => {
		const screen = await render(LoginForm, { onsuccess: vi.fn(), next: '/matches' });
		const button = screen.getByRole('button', { name: NAME });
		const own = screen.getByRole('button', { name: 'Sign in', exact: true });
		await expect.element(button).toBeVisible();
		expect(
			own.element().compareDocumentPosition(button.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await screen.getByLabelText('Email').fill('tamsin.vale@example.com');
		await screen.getByLabelText('Password', { exact: true }).fill('a-long-enough-pass');
		await button.click();
		expect(vi.mocked(startRoundTrip).mock.calls[0][1].next).toBe('/matches');
		await expect.element(own).toHaveAttribute('aria-disabled', 'true');
		(own.element() as HTMLElement).click();
		expect(login).not.toHaveBeenCalled();
	});

	it('Create account has it on the first screen, with next', async () => {
		const screen = await render(SignupForm, {
			onsuccess: vi.fn(),
			next: '/organizer/invites/made-up-key',
			places: new PlaceSearch()
		});
		await screen.getByRole('button', { name: NAME }).click();
		expect(vi.mocked(startRoundTrip).mock.calls[0][1].next).toBe('/organizer/invites/made-up-key');
		await expect
			.element(screen.getByRole('button', { name: 'Continue', exact: true }))
			.toHaveAttribute('aria-disabled', 'true');
	});
});
