/**
 * While a sign out is under way (frontend#652) the app reads nothing more about the player, and the
 * record form they left open keeps nothing on this device. The real sign out runs, and only `fetch`
 * is a stand-in. Made-up addresses and codes only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { SignOutButton, session } from '#lib/features/auth/index.js';
import { devicePush } from '#lib/features/notifications/index.js';
import { OwnCodeGate, myCode } from '#lib/features/players/index.js';
import { RecordMatchForm } from '#lib/features/record-match/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(async () => {}),
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/record') } }));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const CODE = buildCode('player', '9HJD3XK') as PlayerCode;
const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const kept = () => Object.keys(sessionStorage).filter((key) => key.includes('record-draft'));
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Answers the sign out. Until then it is out. */
let answer: (() => void) | null;

beforeEach(() => {
	sessionStorage.clear();
	answer = null;
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const json = (status: number, body: unknown) =>
				new Response(JSON.stringify(body), {
					status,
					headers: { 'content-type': 'application/json' }
				});
			if (new Request(input, init).method !== 'DELETE') return json(200, {});
			await new Promise<void>((resolve) => (answer = resolve));
			return json(401, { status: 401, data: { flows: [{ id: 'login' }] } });
		})
	);
	vi.spyOn(devicePush, 'check').mockResolvedValue();
	vi.spyOn(devicePush, 'forget').mockResolvedValue();
	vi.spyOn(myCode, 'peek').mockResolvedValue();
	vi.spyOn(myCode, 'load').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.organizers = [];
	myCode.status = 'ready';
	myCode.code = CODE;
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	myCode.reset();
	session.reset();
	sessionStorage.clear();
});

async function pressSignOut() {
	const button = await render(SignOutButton, {});
	const [own] = button.container.querySelectorAll('button');
	own.click();
	await vi.waitFor(() => expect(answer).not.toBeNull());
}

async function finish() {
	answer!();
	await vi.waitFor(() => expect(session.status).toBe('signed_out'));
	await pause();
}

it('does not ask for the code again', async () => {
	await render(RootLayout, { children, params: {}, data: {} } as never);
	await render(OwnCodeGate, { signedOut: 'Sign in.', children } as never);
	await pressSignOut();
	await pause();
	expect(myCode.status).toBe('idle');
	expect(myCode.peek).not.toHaveBeenCalled();
	expect(myCode.load).not.toHaveBeenCalled();
	await finish();
	expect(myCode.peek).not.toHaveBeenCalled();
});

it('keeps no record form that changes meanwhile', async () => {
	await render(RootLayout, { children, params: {}, data: {} } as never);
	const form = await render(RecordMatchForm, { own: CODE, onrecorded: () => {} });
	const points = form.getByLabelText("Game 1, your team's points");
	await points.fill('7');
	await vi.waitFor(() => expect(kept()).toHaveLength(1));
	await pressSignOut();
	expect(kept()).toEqual([]);
	await points.fill('8');
	await pause();
	expect(kept()).toEqual([]);
	await finish();
	expect(kept()).toEqual([]);
	// The form can still be on screen for a moment, on the way to Sign in.
	await points.fill('9');
	await pause();
	expect(kept()).toEqual([]);
});
