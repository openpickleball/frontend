/**
 * A CSRF refusal is sent again by the client with a fresh token. When that second send is taken
 * (202) and its body is then cut off, the upload is still accepted: the form must show the
 * received state, not invite another upload. The answers come from a fetch given to the real
 * client, as production passes one.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CSRF_COOKIE_NAME, createApi } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { previewOf } from './review-testing.js';
import { UploadForm } from './upload-form.svelte.js';

const uploads: string[] = [];

/** The first upload is refused for CSRF; the second is taken, and its body drops. */
const csrfThenDropped: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	if (request.method !== 'POST') return new Response(null, { status: 204 });
	// The check before the recording.
	if (request.url.endsWith('/preview')) return Response.json(previewOf({}));
	uploads.push(request.url);
	if (uploads.length === 1) {
		return new Response(JSON.stringify({ code: 'forbidden', message: 'CSRF check Failed' }), {
			status: 403,
			headers: { 'Content-Type': 'application/json' }
		});
	}
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode('{"code": "F-'));
		},
		pull(controller) {
			controller.error(new TypeError('The connection dropped.'));
		}
	});
	return new Response(body, { status: 202, headers: { 'Content-Type': 'application/json' } });
};

beforeEach(() => {
	uploads.length = 0;
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('treats a 202 on the CSRF retry whose body read fails as accepted', async () => {
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: csrfThenDropped,
		getCookies: () => `${CSRF_COOKIE_NAME}=made-up-token`
	});
	const form = new UploadForm('E-SEED-0002');
	form.file = new File(['matchType,scoreType\nS,RALLY'], 'r.csv', { type: 'text/csv' });
	expect(await form.check({ api })).toEqual({ kind: 'review' });
	const outcome = await form.record({ api });
	expect(uploads).toHaveLength(2);
	expect(outcome.kind).toBe('failed');
	expect(form.formError?.message).toMatch(/no need to send it again/i);
	expect(form.received).toBe(true);
});
