/**
 * One sign out on the whole device (frontend#652): every button shows it, a second press joins it,
 * and it ends where the first press said, wherever the player is by then. Made-up values only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import SignOutButton from './components/sign-out-button.svelte';
import { setSignOutWarning } from './services.js';
import { session } from './session.svelte.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));

const before = window.location.href;
const at = (path: string) => window.history.replaceState(window.history.state, '', path);
const INVITE = '/organizer/invites/made-up-key';
const next = `?next=${encodeURIComponent(INVITE)}`;

let sent: number;
let answer: (status: number) => void;

beforeEach(() => {
	vi.mocked(goto).mockClear();
	sent = 0;
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			if (new Request(input, init).method !== 'DELETE') return new Response('{}');
			sent += 1;
			const status = await new Promise<number>((resolve) => (answer = resolve));
			return new Response(JSON.stringify({ status, data: { flows: [{ id: 'login' }] } }), {
				status,
				headers: { 'content-type': 'application/json' }
			});
		})
	);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});
afterEach(() => {
	vi.unstubAllGlobals();
	at(before);
	session.reset();
});

const press = (screen: { container: HTMLElement }) =>
	screen.container.querySelector('button')!.click();

describe('one sign out at a time', () => {
	it('is joined by a press somewhere else, with no second warning, call or page', async () => {
		at(INVITE);
		const first = await render(SignOutButton);
		const second = await render(SignOutButton);
		press(first);
		await vi.waitFor(() => expect(sent).toBe(1));
		const warned = vi.fn(() => 'Made-up warning.');
		const stop = setSignOutWarning(warned);
		at('/settings');
		const button = second.container.querySelector('button')!;
		await vi.waitFor(() => expect(button.getAttribute('aria-busy')).toBe('true'));
		press(second);
		stop();
		expect(warned).not.toHaveBeenCalled();
		answer(401);
		await vi.waitFor(() => expect(goto).toHaveBeenCalled());
		expect(sent).toBe(1);
		// The first press was on the invite. The page that shows now holds none, so it stays behind.
		expect(vi.mocked(goto).mock.calls).toEqual([
			[`/account/login${next}`, { replaceState: false, invalidateAll: true, reset: true }]
		]);
		expect(session.status).toBe('signed_out');
	});
});

it.each([
	['an invite', INVITE],
	['a link request', '/link/consent?request=made-up']
])('leaves %s that opened meanwhile out of the history', async (_, path) => {
	at('/settings');
	press(await render(SignOutButton));
	await vi.waitFor(() => expect(sent).toBe(1));
	at(path);
	answer(500);
	await vi.waitFor(() => expect(goto).toHaveBeenCalled());
	expect(vi.mocked(goto).mock.calls).toEqual([
		['/account/sign-out', { replaceState: true, invalidateAll: true, reset: true }]
	]);
	expect(session.signOutUnconfirmed).toBe(true);
});
