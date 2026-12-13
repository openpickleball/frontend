import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { loadPage, session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import ContinueLinking from './continue-linking.svelte';

// The one place that loads a page from the server. Here it would end the test page.
vi.mock('#lib/features/auth/page-load.js', () => ({ loadPage: vi.fn() }));

const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc';

beforeEach(() => {
	vi.mocked(loadPage).mockReset();
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

describe('ContinueLinking', () => {
	it('waits for the player, and never goes on by itself', async () => {
		const screen = await render(ContinueLinking, { authorize: AUTHORIZE });
		await expect
			.element(
				screen.getByRole('heading', {
					level: 1,
					name: 'Continue linking your account',
					exact: true
				})
			)
			.toBeVisible();
		expect(screen.getByRole('button', { name: 'Continue', exact: true }).elements()).toHaveLength(
			1
		);
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(loadPage).not.toHaveBeenCalled();
	});

	it('loads the authorize address once, however often Continue is pressed', async () => {
		const screen = await render(ContinueLinking, { authorize: AUTHORIZE });
		const button = screen.getByRole('button', { name: 'Continue' }).element() as HTMLElement;
		button.click();
		button.click();
		expect(vi.mocked(loadPage).mock.calls).toEqual([[AUTHORIZE]]);
	});

	it('has no button without an authorize address, and says to start again', async () => {
		const screen = await render(ContinueLinking, { authorize: null });
		await expect.element(screen.getByText('This request has ended.')).toBeVisible();
		await expect
			.element(screen.getByText('Go back to the app you came from and start again.'))
			.toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('says two-factor must be set up first, and links to it instead of Continue', async () => {
		session.mfaEnrolled = false;
		myCode.status = 'mfa-required';
		const screen = await render(ContinueLinking, { authorize: AUTHORIZE });
		await expect
			.element(screen.getByText('Your account needs two-factor authentication.'))
			.toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Set up two-factor' }))
			.toHaveAttribute('href', '/profile/two-factor');
		expect(screen.getByRole('button', { name: 'Continue' }).elements()).toHaveLength(0);
	});

	it('keeps Continue once two-factor is on', async () => {
		session.mfaEnrolled = true;
		myCode.status = 'mfa-required';
		const screen = await render(ContinueLinking, { authorize: AUTHORIZE });
		await expect.element(screen.getByRole('button', { name: 'Continue' })).toBeVisible();
		expect(screen.getByRole('link', { name: 'Set up two-factor' }).elements()).toHaveLength(0);
	});

	it('asks the backend for the player, so a two-factor refusal is heard', async () => {
		await render(ContinueLinking, { authorize: AUTHORIZE });
		expect(myCode.load).toHaveBeenCalledOnce();
	});
});
