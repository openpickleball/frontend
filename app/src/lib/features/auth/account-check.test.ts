/**
 * A tab left open for one player must not act as another who signed in in another tab. Each change
 * asks the backend who is signed in first. Made-up addresses only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ACCOUNT_CHANGED, createApi, unwrap } from '#lib/api/index.js';
import { watchAccountBeforeChanges } from './account-check';
import { resetBootstrap } from './bootstrap';
import { session } from './session.svelte';

const ANN = 'quill@example.com';
const BEA = 'wren@example.com';

const signedInAs = (email: string) =>
	Response.json({ status: 200, data: { user: { email } } }, { status: 200 });
const signedOut = () =>
	Response.json({ status: 401, data: { flows: [{ id: 'login' }] } }, { status: 401 });

let answer: () => Response | Promise<Response>;
let changes: string[];
let reads: number;
let stop: () => void;
const onOther = vi.fn();

const api = createApi({
	baseUrl: 'http://localhost',
	getCookies: () => 'csrftoken=token',
	fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
		const request = new Request(input, init);
		const { pathname } = new URL(request.url);
		if (pathname.endsWith('/auth/session')) {
			reads++;
			return answer();
		}
		if (request.method !== 'GET') changes.push(pathname);
		return Response.json({});
	}
});

const confirm = () =>
	unwrap(
		api.open.POST('/api/v1/matches/{code}/confirm', {
			params: { path: { code: 'M-AAAA-AAAA-AAAA' } }
		})
	);

beforeEach(() => {
	changes = [];
	reads = 0;
	onOther.mockClear();
	session.apply({ status: 'signed_in', email: ANN });
	stop = watchAccountBeforeChanges(onOther, { api });
});
afterEach(() => {
	stop();
	resetBootstrap();
	session.reset();
});

it('sends a change for the account that is still signed in', async () => {
	answer = () => signedInAs(ANN);
	await confirm();
	expect(changes).toHaveLength(1);
	expect(onOther).not.toHaveBeenCalled();
});

it('sends nothing for another account, and follows it', async () => {
	answer = () => signedInAs(BEA);
	await expect(confirm()).rejects.toMatchObject({ code: ACCOUNT_CHANGED, status: null });
	expect(changes).toEqual([]);
	expect(session.email).toBe(BEA);
	expect(onOther).toHaveBeenCalledExactlyOnceWith(BEA);
});

it('tells once when several changes find the other account', async () => {
	answer = () => signedInAs(BEA);
	const results = await Promise.allSettled([confirm(), confirm()]);
	expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
	expect(changes).toEqual([]);
	expect(onOther).toHaveBeenCalledOnce();
});

it('sends nothing when the account here changed while it asked', async () => {
	answer = () => {
		session.apply({ status: 'signed_in', email: BEA });
		return signedInAs(BEA);
	};
	await expect(confirm()).rejects.toMatchObject({ code: ACCOUNT_CHANGED });
	expect(changes).toEqual([]);
	// The page follows that account already.
	expect(onOther).not.toHaveBeenCalled();
});

it('sends nothing when the backend does not say who is signed in', async () => {
	answer = () => {
		throw new TypeError('made-up lost connection');
	};
	await expect(confirm()).rejects.toMatchObject({ kind: 'network' });
	answer = () => new Response('', { status: 502 });
	await expect(confirm()).rejects.toMatchObject({ kind: 'server' });
	expect(changes).toEqual([]);
	expect(session.email).toBe(ANN);
});

it('leaves an ended session to the answer of the change', async () => {
	answer = signedOut;
	await confirm();
	expect(changes).toHaveLength(1);
	expect(session.email).toBe(ANN);
});

it('asks nothing when nobody is signed in here, or while a sign out is under way', async () => {
	session.beginSignOut();
	await confirm();
	session.endSignOut();
	session.apply({ status: 'signed_out' });
	await confirm();
	expect(reads).toBe(0);
	expect(changes).toHaveLength(2);
});
