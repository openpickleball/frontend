/**
 * `api.beforeChange`: a check that runs before every change, and again before the one resend after a
 * CSRF refusal. When it throws, nothing is sent.
 */
import { describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi } from './client';
import { CSRF_COOKIE_NAME } from './csrf';

const refusal = new Error('made-up refusal');
const code = { params: { path: { code: 'M-AAAA-AAAA-AAAA' } } };

function setup(answer: () => Response = () => Response.json({})) {
	const sent: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init);
			sent.push(`${request.method} ${new URL(request.url).pathname}`);
			return request.method === 'GET' ? Response.json({}) : answer();
		},
		getCookies: () => `${CSRF_COOKIE_NAME}=token`
	});
	return { api, sent };
}

describe('beforeChange', () => {
	it('sends nothing when the check throws, on the API and for a file upload', async () => {
		const { api, sent } = setup();
		api.beforeChange(() => async () => {
			throw refusal;
		});
		await expect(api.open.POST('/api/v1/matches/{code}/confirm', code)).rejects.toBe(refusal);
		await expect(api.upload.DELETE('/api/v1/me/player/picture')).rejects.toBe(refusal);
		expect(sent).toEqual([]);
	});

	it('sends the change once the check has passed', async () => {
		const { api, sent } = setup();
		const order: string[] = [];
		api.beforeChange(() => async () => void order.push(`checked after ${sent.length}`));
		await api.open.POST('/api/v1/matches/{code}/confirm', code);
		expect(order).toEqual(['checked after 0']);
		expect(sent).toEqual(['POST /api/v1/matches/M-AAAA-AAAA-AAAA/confirm']);
	});

	it('checks no read', async () => {
		const { api } = setup();
		const begin = vi.fn(() => null);
		api.beforeChange(begin);
		await api.open.GET('/api/v1/me/player');
		expect(begin).not.toHaveBeenCalled();
	});

	it('checks the account changes of allauth, and not a sign in, a reset or a sign out', async () => {
		const { api, sent } = setup();
		api.beforeChange(() => async () => {
			throw refusal;
		});
		const params = allauthParams;
		await expect(
			api.allauth.DELETE('/_allauth/{client}/v1/account/authenticators/totp', { params })
		).rejects.toBe(refusal);
		await expect(
			api.allauth.PUT('/_allauth/{client}/v1/account/email', {
				params,
				body: { email: 'quill@example.com' }
			})
		).rejects.toBe(refusal);
		await expect(
			api.allauth.DELETE('/_allauth/{client}/v1/auth/sessions', {
				params,
				body: { sessions: ['1'] }
			})
		).rejects.toBe(refusal);
		expect(sent).toEqual([]);

		await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params });
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params,
			body: { email: 'quill@example.com', password: 'made-up' }
		});
		expect(sent).toHaveLength(2);
	});

	it('checks again before the resend after a CSRF refusal, which a sign in elsewhere causes', async () => {
		const { api, sent } = setup(() =>
			Response.json({ code: 'forbidden', message: 'CSRF check Failed' }, { status: 403 })
		);
		let checks = 0;
		const begin = vi.fn(() => async () => {
			if (++checks === 2) throw refusal;
		});
		api.beforeChange(begin);
		await expect(api.open.POST('/api/v1/matches/{code}/confirm', code)).rejects.toBe(refusal);
		// One start, so the second check is about the player who pressed.
		expect(begin).toHaveBeenCalledOnce();
		expect(sent.filter((call) => call.startsWith('POST'))).toHaveLength(1);
	});

	it('stops checking once it is removed', async () => {
		const { api, sent } = setup();
		const stop = api.beforeChange(() => async () => {
			throw refusal;
		});
		stop();
		await api.open.POST('/api/v1/matches/{code}/confirm', code);
		expect(sent).toHaveLength(1);
	});
});
