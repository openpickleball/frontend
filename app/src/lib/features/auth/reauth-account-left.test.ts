/**
 * The account that made a call can leave while the call waits (issue 522): a sign-out, another
 * player signing in, or the same player signing in again. A late request to reauthenticate then
 * opened the prompt for whoever was there, and confirming it repeated the call on their account.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAppError } from '#lib/api/index.js';
import { ReauthCancelled, reauthPrompt, withReauth } from './reauth.svelte';
import { session } from './session.svelte';

const ME = 'player@example.com';
const OTHER = 'other@example.com';

const allauthAsks = () =>
	toAppError(
		{
			status: 401,
			data: { flows: [{ id: 'reauthenticate' }] },
			meta: { is_authenticated: true }
		},
		new Response(null, { status: 401 })
	);

const openAsks = () =>
	toAppError(
		{ code: 'reauthentication_required', message: 'Confirm it is you.', errors: [] },
		new Response(null, { status: 403 })
	);

const signIn = (email: string) => session.apply({ status: 'signed_in', email });
const signOut = () => session.apply({ status: 'signed_out' });

const LEAVES: [string, () => void][] = [
	['nobody is signed in', signOut],
	['another player is signed in', () => signIn(OTHER)],
	[
		'the same player signed out and in again',
		() => {
			signOut();
			signIn(ME);
		}
	]
];

/** Let every promise that can settle do so. */
const settled = () => new Promise((resolve) => setTimeout(resolve));

/** A call whose first answer waits for `refuse`. Any later call goes through. */
function setup() {
	let refuse!: (error: Error) => void;
	const first = new Promise<string>((_, reject) => (refuse = reject));
	const call = vi.fn<() => Promise<string>>().mockReturnValueOnce(first).mockResolvedValue('done');
	const outcome = withReauth(call).catch((error: unknown) => error);
	return { call, outcome, refuse };
}

beforeEach(() => signIn(ME));

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
});

describe('a request to reauthenticate that arrives after the account left', () => {
	it.each(LEAVES)('opens no prompt and sends nothing more when %s', async (_, leave) => {
		const { call, outcome, refuse } = setup();
		leave();
		refuse(allauthAsks());
		await settled();
		expect(reauthPrompt.request).toBeNull();
		expect(await outcome).toBeInstanceOf(ReauthCancelled);
		expect(call).toHaveBeenCalledTimes(1);
	});

	it("does the same for the OPEN API's 403", async () => {
		const { call, outcome, refuse } = setup();
		signIn(OTHER);
		refuse(openAsks());
		await settled();
		expect(reauthPrompt.request).toBeNull();
		expect(await outcome).toBeInstanceOf(ReauthCancelled);
		expect(call).toHaveBeenCalledTimes(1);
	});

	it('still throws any other error as it came', async () => {
		const { outcome, refuse } = setup();
		const ended = toAppError({ status: 401, data: {} }, new Response(null, { status: 401 }));
		signOut();
		refuse(ended);
		expect(await outcome).toBe(ended);
	});
});

describe('the account leaving between the confirmation and the second call', () => {
	it.each(LEAVES)('sends nothing more when %s', async (_, leave) => {
		const { call, outcome, refuse } = setup();
		refuse(allauthAsks());
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		leave();
		expect(await outcome).toBeInstanceOf(ReauthCancelled);
		expect(call).toHaveBeenCalledTimes(1);
	});
});

describe('the account that stays', () => {
	it('confirms and sends once more, also when its session is read again meanwhile', async () => {
		const { call, outcome, refuse } = setup();
		signIn(ME);
		refuse(allauthAsks());
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		signIn(ME);
		reauthPrompt.settle(true);
		expect(await outcome).toBe('done');
		expect(call).toHaveBeenCalledTimes(2);
	});

	it('is not held back by an account that left before the call', async () => {
		signOut();
		signIn(OTHER);
		const { call, outcome, refuse } = setup();
		refuse(allauthAsks());
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		expect(await outcome).toBe('done');
		expect(call).toHaveBeenCalledTimes(2);
	});
});
