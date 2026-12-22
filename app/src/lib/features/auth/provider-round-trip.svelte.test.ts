/**
 * The start of a sign-in with a provider (frontend#765): the config read first, then one real form.
 * Runs in the browser, because it is about the page: its cookie, its referrer policy and its address.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { startRoundTrip } from './provider-sign-in';

const CONFIG = {
	data: {
		socialaccount: { providers: [{ id: 'dummy', name: 'Dummy', flows: ['provider_redirect'] }] }
	}
};
const INVITE = '/account/login?next=%2Forganizer%2Finvites%2Fmade-up-key';

let answer: () => Response | Promise<Response>;
const api = createApi({ fetch: async () => answer() });
/** Each form sent: its address, method and fields. */
const sent: { action: string; method: string; fields: Record<string, unknown> }[] = [];
let address: string;
let state: unknown;

beforeEach(() => {
	sent.length = 0;
	address = window.location.href;
	state = window.history.state;
	document.cookie = 'csrftoken=made-up-token; path=/';
	answer = () => Response.json(CONFIG);
	vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
		this: HTMLFormElement
	) {
		expect(this.isConnected).toBe(true);
		sent.push({
			action: new URL(this.action).pathname,
			method: this.method,
			fields: Object.fromEntries(new FormData(this))
		});
	});
});

afterEach(() => {
	vi.restoreAllMocks();
	window.history.replaceState(state, '', address);
	document.cookie = 'csrftoken=; path=/; max-age=0';
	document.head.querySelectorAll('meta[name="referrer"]').forEach((meta) => meta.remove());
});

const start = (options: Partial<Parameters<typeof startRoundTrip>[1]> = {}) =>
	startRoundTrip('dummy', { process: 'login', next: null, api, ...options });

describe('startRoundTrip', () => {
	it('sends one form with the token, and leaves none in the page', async () => {
		await start({ process: 'connect', next: '/profile/security' });
		expect(sent).toEqual([
			{
				action: '/_allauth/browser/v1/auth/provider/redirect',
				method: 'post',
				fields: {
					provider: 'dummy',
					process: 'connect',
					callback_url: '/account/provider/callback?next=%2Fprofile%2Fsecurity',
					csrfmiddlewaretoken: 'made-up-token'
				}
			}
		]);
		expect(document.querySelector('form')).toBeNull();
	});

	it('sends only the origin to other pages, after any other policy', async () => {
		const secret = document.createElement('meta');
		secret.name = 'referrer';
		secret.content = 'no-referrer';
		document.head.append(secret);
		await start();
		expect([...document.head.querySelectorAll('meta[name="referrer"]')].at(-1)).toHaveProperty(
			'content',
			'strict-origin'
		);
	});

	it("takes an invite out of this page's entry, the state included", async () => {
		const length = window.history.length;
		window.history.replaceState({ kept: 1, pageUrl: new URL(INVITE, address).href }, '', INVITE);
		await start({ next: '/organizer/invites/made-up-key' });
		expect(window.location.pathname + window.location.search).toBe('/account/login');
		expect(window.history.state).toEqual({
			kept: 1,
			pageUrl: new URL('/account/login', address).href
		});
		expect(window.history.length).toBe(length);
		expect(sent[0].fields.callback_url).toContain('made-up-key');
	});

	it('leaves any other address alone', async () => {
		window.history.replaceState(null, '', '/account/login?next=%2Fmatches');
		await start({ next: '/matches' });
		expect(window.location.search).toBe('?next=%2Fmatches');
	});

	it.each([
		['the config fails', () => new Response('{}', { status: 500 }), 'server'],
		['there is no connection', () => Promise.reject(new TypeError('offline')), 'network'],
		['the provider was turned off', () => Response.json({ data: {} }), 'not_found']
	])('sends nothing when %s', async (_, reply, kind) => {
		answer = reply;
		window.history.replaceState(null, '', INVITE);
		await expect(start()).rejects.toMatchObject({ kind });
		expect(sent).toEqual([]);
		expect(window.location.search).not.toBe('');
	});

	it('sends nothing without a token', async () => {
		document.cookie = 'csrftoken=; path=/; max-age=0';
		await expect(start()).rejects.toMatchObject({ code: 'no_csrf_token' });
		expect(sent).toEqual([]);
	});

	it('sends nothing once the page that asked is gone', async () => {
		await start({ wanted: () => false });
		expect(sent).toEqual([]);
	});

	it('stores nothing in the browser', async () => {
		localStorage.clear();
		sessionStorage.clear();
		await start({ next: '/matches' });
		expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
	});
});
