/**
 * A 202 whose headers arrived but whose body was cut off (the connection dropped) is still an
 * accepted upload: the backend has the file. The form must not ask for another upload.
 *
 * The answer comes from a fetch given to the real client, as production passes one, and not from
 * msw/node: msw/node turns an error in the body stream into a rejected fetch, so the 202 would
 * never reach the app. A browser resolves fetch with the status first and fails the body read.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CSRF_COOKIE_NAME, createApi } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { previewOf } from './review-testing.js';
import { UploadForm } from './upload-form.svelte.js';

/** Answers the upload with a 202 whose body fails partway through the read. */
const droppedAfterHeaders: typeof fetch = async (input, init) => {
	// The check before the recording.
	if (new Request(input, init).url.endsWith('/preview')) return Response.json(previewOf({}));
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
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('treats a 202 whose body read fails as accepted, without asking to try again', async () => {
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: droppedAfterHeaders,
		getCookies: () => `${CSRF_COOKIE_NAME}=made-up-token`
	});
	const form = new UploadForm('E-SEED-0002');
	form.file = new File(['matchType,scoreType\nS,RALLY'], 'r.csv', { type: 'text/csv' });
	expect(await form.check({ api })).toEqual({ kind: 'review' });
	const outcome = await form.record({ api });
	expect(outcome.kind).toBe('failed');
	expect(form.formError?.message).toMatch(/no need to send it again/i);
	expect(form.received).toBe(true);
});
