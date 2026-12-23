/**
 * No page reads the player's code while a sign out is under way or not confirmed (frontend#652):
 * the answer would bring the last player back into memory. If the player turns out to be signed in
 * still, what a page needs is loaded then. Made-up addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import { ContinueLinking, LinkConsent } from '#lib/features/linking/index.js';
import { OwnCodeGate, myCode, viewerCode } from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	goto: vi.fn(async () => {}),
	invalidateAll: vi.fn(async () => {}),
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/sessions') } }));
// Catch what the layout runs after the player accepted the updated terms.
let accepted: (() => void) | null = null;
vi.mock('#lib/features/auth/agreements.svelte.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchAgreementsRequired: vi.fn((onAccepted: () => void) => {
		accepted = onAccepted;
		return () => {};
	})
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		vi.fn(
			async () => new Response('{"code":"not_found","message":"x","errors":[]}', { status: 404 })
		)
	);
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.organizers = [];
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
});

const pages: [string, () => Promise<unknown>][] = [
	[
		'the record page',
		() => render(OwnCodeGate, { reloadOnOpen: true, signedOut: 'Sign in.', children } as never)
	],
	['the Continue page', () => render(ContinueLinking, { authorize: '/oauth/authorize/?state=x' })],
	['the consent page', () => render(LinkConsent, { request: 'a'.repeat(43) })]
];

it.each(pages)('%s waits for a sign out, and then loads the code once', async (_, open) => {
	session.beginSignOut();
	await open();
	await pause();
	expect(myCode.load).not.toHaveBeenCalled();
	session.endSignOut();
	await pause();
	expect(myCode.load).toHaveBeenCalledOnce();
});

it('the record page asks for nothing after a sign out that was not confirmed', async () => {
	session.markSignOutUnconfirmed();
	await render(OwnCodeGate, { reloadOnOpen: true, signedOut: 'Sign in.', children } as never);
	await pause();
	expect(myCode.load).not.toHaveBeenCalled();
});

it('the reads after the updated terms are accepted wait too', async () => {
	await render(RootLayout, { children, params: {}, data: {} } as never);
	myCode.status = 'agreements-required';
	session.beginSignOut();
	accepted!();
	await pause();
	expect(myCode.load).not.toHaveBeenCalled();
	session.endSignOut();
	await pause();
	expect(myCode.load).toHaveBeenCalledOnce();
});

it('a read after the accept does not join one the hold may still refuse (frontend#864)', async () => {
	const mine = () =>
		vi
			.mocked(fetch)
			.mock.calls.filter(([request]) => (request as Request).url.endsWith('/me/player'));
	const answers: (() => void)[] = [];
	vi.mocked(fetch).mockImplementation(async (request) => {
		if ((request as Request).url.endsWith('/me/player'))
			await new Promise<void>((resolve) => answers.push(resolve));
		return new Response('{"code":"not_found","message":"x","errors":[]}', { status: 404 });
	});
	await render(RootLayout, { children, params: {}, data: {} } as never);
	await pause();
	expect(mine()).toHaveLength(1);
	accepted!();
	const after = viewerCode(null);
	await pause();
	expect(mine()).toHaveLength(2);
	for (const answer of answers) answer();
	expect(await after).toBeNull();
});
