import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent, type Locator } from 'vitest/browser';
import { toAppError } from '#lib/api/index.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import type { SignedInSession } from '../sessions.js';
import SignedInSessions from './signed-in-sessions.svelte';

/** Stands in for SvelteKit's `invalidateAll`, which re-runs the guard. */
const navigation = { invalidateAll: vi.fn(async () => {}) };

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600 * 1000);

const current: SignedInSession = {
	id: 'current-id',
	current: true,
	device: 'Chrome on Android',
	userAgent: 'x',
	ip: '192.0.2.10',
	signedInAt: hoursAgo(1),
	lastSeenAt: null
};
const iphone: SignedInSession = {
	id: 'iphone-id',
	current: false,
	device: 'Safari on iPhone',
	userAgent: 'x',
	ip: '198.51.100.24',
	signedInAt: hoursAgo(48),
	lastSeenAt: hoursAgo(5)
};
const unknown: SignedInSession = {
	id: 'unknown-id',
	current: false,
	device: null,
	userAgent: 'okhttp/4.12.0',
	ip: '203.0.113.71',
	signedInAt: hoursAgo(72),
	lastSeenAt: null
};

const allauthError = (status: number, body: object) =>
	toAppError(body, new Response(null, { status }));

/** The text a locator's first element shows, spaces collapsed. Empty while it is not there. */
const textOf = (locator: Locator) =>
	(locator.elements()[0]?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Focus is on `element` or the box around it that takes focus, never left on the page body. */
const holdsFocus = (element: Element) => {
	const active = document.activeElement;
	return active !== null && active !== document.body && active.contains(element);
};

type End = (ids: readonly string[]) => Promise<SignedInSession[]>;

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	navigation.invalidateAll.mockClear();
	reauthPrompt.settle(false);
	session.reset();
});

const signOutIphone = { name: /^Sign out Safari on iPhone/ };
const signOutAll = { name: 'Sign out of all other devices' };

describe('SignedInSessions', () => {
	it('lists each session with its device, time and IP address, this one marked', async () => {
		const listSessions = vi.fn(async () => [current, iphone, unknown]);
		const screen = await render(SignedInSessions, { deps: { listSessions } });
		const rows = screen.getByTestId('session-row');
		await expect.poll(() => textOf(rows.first())).toMatch(/Chrome on Android/);
		await expect.poll(() => textOf(rows.first())).toMatch(/This device/);
		await expect.poll(() => textOf(rows.first())).toMatch(/IP address 192\.0\.2\.10/);
		expect(rows.first().getByRole('button').elements()).toHaveLength(0);

		await expect.poll(() => textOf(rows.nth(1))).toMatch(/Signed in 2 days ago/);
		await expect.poll(() => textOf(rows.nth(1))).toMatch(/Last used 5 hours ago/);
		await expect.poll(() => textOf(rows.nth(1))).toMatch(/IP address 198\.51\.100\.24/);
		// The raw text when the user agent can't be read.
		await expect.poll(() => textOf(rows.nth(2))).toMatch(/okhttp\/4\.12\.0/);
		await expect.poll(() => textOf(rows.nth(2))).not.toMatch(/This device/);

		const time = rows.nth(1).getByText('2 days ago');
		await expect.element(time).toHaveAttribute('datetime', iphone.signedInAt.toISOString());
		await expect
			.element(time)
			.toHaveAttribute(
				'title',
				new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(
					iphone.signedInAt
				)
			);
	});

	it('says how long a session lasts and which changes end them', async () => {
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current] }
		});
		await expect
			.poll(() => textOf(screen.getByRole('region', { name: 'How long you stay signed in' })))
			.toContain(
				'A device stays signed in for 30 days after you sign in, or until it goes 7 days without being used, whichever comes first. If you help run an organizer or a club, devices are signed out sooner. Changing your password signs out your other devices. Resetting it signs out every device, this one too.'
			);
	});

	it('says when this is the only device, with no sign out', async () => {
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current] }
		});
		await expect
			.element(screen.getByText('This is the only device signed in to your account.'))
			.toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});

	it('signs out one session by its id, then shows the answer and moves focus to the notice', async () => {
		const endSessions = vi.fn<End>(async () => [current, unknown]);
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone, unknown], endSessions }
		});
		await screen.getByRole('button', signOutIphone).click();
		expect(endSessions).toHaveBeenCalledWith(['iphone-id']);
		const notice = screen.getByText('Signed out of Safari on iPhone.');
		await expect.element(notice).toBeVisible();
		await expect.poll(() => holdsFocus(notice.element())).toBe(true);
		expect(screen.getByTestId('session-row').elements()).toHaveLength(2);
		expect(screen.getByRole('button', signOutIphone).elements()).toHaveLength(0);
	});

	it('signs out every other session in one call', async () => {
		const endSessions = vi.fn<End>(async () => [current]);
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone, unknown], endSessions }
		});
		await screen.getByRole('button', signOutAll).click();
		expect(endSessions).toHaveBeenCalledTimes(1);
		expect(endSessions).toHaveBeenCalledWith(['iphone-id', 'unknown-id']);
		await expect.element(screen.getByText('Signed out of 2 other devices.')).toBeVisible();
		await expect
			.element(screen.getByText('This is the only device signed in to your account.'))
			.toBeVisible();
	});

	it('sends nothing more while a sign out runs', async () => {
		let finish: (value: SignedInSession[]) => void = () => {};
		const endSessions = vi.fn<End>(() => new Promise((resolve) => (finish = resolve)));
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone, unknown], endSessions }
		});
		await screen.getByRole('button', signOutIphone).click();
		await expect
			.element(screen.getByRole('button', signOutIphone))
			.toHaveAttribute('aria-busy', 'true');
		await expect
			.element(screen.getByRole('button', signOutAll))
			.toHaveAttribute('aria-disabled', 'true');
		// aria-disabled keeps the button focusable and pressable, so press it as a player could.
		(screen.getByRole('button', signOutAll).element() as HTMLButtonElement).click();
		expect(endSessions).toHaveBeenCalledTimes(1);
		finish([current, unknown]);
		await expect
			.element(screen.getByRole('button', signOutAll))
			.toHaveAttribute('aria-disabled', 'false');
	});

	it('asks to reauthenticate when the backend does, and Cancel leaves the page as it was', async () => {
		const endSessions = vi.fn<End>(async () => {
			throw allauthError(401, {
				status: 401,
				data: { flows: [{ id: 'reauthenticate' }] },
				meta: { is_authenticated: true }
			});
		});
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone], endSessions }
		});
		await screen.getByRole('button', signOutIphone).click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect
			.element(screen.getByRole('button', signOutIphone))
			.toHaveAttribute('aria-busy', 'false');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		expect(screen.getByTestId('session-row').elements()).toHaveLength(2);
	});

	it('sends the call again after the player reauthenticates', async () => {
		const endSessions = vi
			.fn<End>()
			.mockRejectedValueOnce(
				allauthError(401, {
					status: 401,
					data: { flows: [{ id: 'reauthenticate' }] },
					meta: { is_authenticated: true }
				})
			)
			.mockResolvedValueOnce([current]);
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone], endSessions }
		});
		await screen.getByRole('button', signOutIphone).click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		await expect.element(screen.getByText('Signed out of Safari on iPhone.')).toBeVisible();
		expect(endSessions).toHaveBeenCalledTimes(2);
	});

	it('reloads the list and says so when a session in it had already ended', async () => {
		const listSessions = vi
			.fn<() => Promise<SignedInSession[]>>()
			.mockResolvedValueOnce([current, iphone, unknown])
			.mockResolvedValueOnce([current, unknown]);
		const endSessions = vi.fn<End>(async () => {
			throw allauthError(400, {
				status: 400,
				errors: [{ code: 'invalid', message: 'Select sessions from your session list.' }]
			});
		});
		const screen = await render(SignedInSessions, { deps: { listSessions, endSessions } });
		await screen.getByRole('button', signOutIphone).click();
		await expect
			.poll(() => textOf(screen.getByRole('alert')))
			.toMatch(/The list changed\. Check it and try again\./);
		expect(listSessions).toHaveBeenCalledTimes(2);
		await expect.poll(() => screen.getByTestId('session-row').elements().length).toBe(2);
	});

	it('shows the message for a 429 and keeps the list', async () => {
		const endSessions = vi.fn<End>(async () => {
			throw allauthError(429, { status: 429 });
		});
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone], endSessions }
		});
		await screen.getByRole('button', signOutIphone).click();
		await expect
			.poll(() => textOf(screen.getByRole('alert')))
			.toMatch(/Too many attempts\. Wait a moment and try again\./);
		expect(screen.getByTestId('session-row').elements()).toHaveLength(2);
		await expect.element(screen.getByRole('button', signOutIphone)).toBeVisible();
	});

	it('offers Try again when the list cannot be read', async () => {
		const listSessions = vi
			.fn<() => Promise<SignedInSession[]>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValueOnce([current]);
		const screen = await render(SignedInSessions, { deps: { listSessions } });
		await expect
			.element(
				screen.getByText(
					"We can't load your signed-in devices right now. Something went wrong on our side. Wait a moment, then try again."
				)
			)
			.toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByText('This device')).toBeVisible();
	});

	it('works with the keyboard: Tab to a sign out and press Enter', async () => {
		const endSessions = vi.fn<End>(async () => [current]);
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, iphone], endSessions }
		});
		await expect.element(screen.getByRole('button', signOutIphone)).toBeVisible();
		await userEvent.tab();
		expect(document.activeElement).toBe(screen.getByRole('button', signOutIphone).element());
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByText('Signed out of Safari on iPhone.')).toBeVisible();
		expect(endSessions).toHaveBeenCalledWith(['iphone-id']);
	});

	it('names a session with no user agent Unknown browser', async () => {
		const blank = { ...unknown, userAgent: '  ' };
		const screen = await render(SignedInSessions, {
			deps: { listSessions: async () => [current, blank] }
		});
		await expect
			.poll(() => textOf(screen.getByTestId('session-row').nth(1)))
			.toMatch(/^Unknown browser/);
	});

	it('moves focus to the message after a refused sign out reloads the list', async () => {
		const listSessions = vi
			.fn<() => Promise<SignedInSession[]>>()
			.mockResolvedValueOnce([current, iphone, unknown])
			.mockResolvedValueOnce([current, unknown]);
		const endSessions = vi.fn<End>(async () => {
			throw allauthError(400, {
				status: 400,
				errors: [{ code: 'invalid', message: 'Select sessions from your session list.' }]
			});
		});
		const screen = await render(SignedInSessions, { deps: { listSessions, endSessions } });
		await screen.getByRole('button', signOutIphone).click();
		const alert = screen.getByRole('alert');
		await expect.poll(() => textOf(alert)).toMatch(/The list changed/);
		await expect.poll(() => holdsFocus(alert.element())).toBe(true);
	});

	for (const [when, deps] of [
		[
			'the list is read',
			{
				listSessions: async () => {
					throw allauthError(401, {
						status: 401,
						data: { flows: [{ id: 'login' }] },
						meta: { is_authenticated: false }
					});
				}
			}
		],
		[
			'a sign out is sent',
			{
				listSessions: async () => [current, iphone],
				endSessions: async () => {
					throw allauthError(401, {
						status: 401,
						data: { flows: [{ id: 'login' }] },
						meta: { is_authenticated: false }
					});
				}
			}
		]
	] as const) {
		it(`sends the player to sign in when this session has ended and ${when}`, async () => {
			const screen = await render(SignedInSessions, {
				deps: { ...deps, invalidateAll: navigation.invalidateAll }
			});
			if (when === 'a sign out is sent') await screen.getByRole('button', signOutIphone).click();
			await vi.waitFor(() => expect(session.status).toBe('signed_out'));
			expect(session.expired).toBe(true);
			expect(navigation.invalidateAll).toHaveBeenCalled();
		});
	}

	for (const when of ['the list is read', 'a sign out is sent'] as const) {
		it(`leaves the next account signed in after a late 401 when ${when} (frontend#609)`, async () => {
			let answer = () => {};
			const late = <T>() =>
				new Promise<T>((_resolve, reject) => {
					answer = () =>
						reject(
							allauthError(401, {
								status: 401,
								data: { flows: [{ id: 'login' }] },
								meta: { is_authenticated: false }
							})
						);
				});
			const listSessions = vi.fn(
				when === 'the list is read'
					? () => late<SignedInSession[]>()
					: async () => [current, iphone]
			);
			const endSessions = vi.fn<End>(() => late<SignedInSession[]>());
			const screen = await render(SignedInSessions, {
				deps: { listSessions, endSessions, invalidateAll: navigation.invalidateAll }
			});
			if (when === 'a sign out is sent') {
				await screen.getByRole('button', signOutIphone).click();
				await vi.waitFor(() => expect(endSessions).toHaveBeenCalled());
			} else {
				await vi.waitFor(() => expect(listSessions).toHaveBeenCalled());
			}
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'next@example.com' });
			answer();
			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(session.email).toBe('next@example.com');
			expect(session.expired).toBe(false);
			expect(navigation.invalidateAll).not.toHaveBeenCalled();
		});
	}

	it('keeps the player signed in when a reauthentication is refused again', async () => {
		const reauth = () =>
			allauthError(401, {
				status: 401,
				data: { flows: [{ id: 'reauthenticate' }] },
				meta: { is_authenticated: true }
			});
		const endSessions = vi.fn<End>(async () => {
			throw reauth();
		});
		const screen = await render(SignedInSessions, {
			deps: {
				listSessions: async () => [current, iphone],
				endSessions,
				invalidateAll: navigation.invalidateAll
			}
		});
		await screen.getByRole('button', signOutIphone).click();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		await expect.poll(() => textOf(screen.getByRole('alert'))).toMatch(/couldn't confirm/);
		expect(session.status).toBe('signed_in');
		expect(navigation.invalidateAll).not.toHaveBeenCalled();
	});
});
