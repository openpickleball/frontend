/**
 * A 202 whose headers arrived but whose body was cut off (the connection dropped) is still an
 * accepted upload: the backend has the file. The form must not ask for another upload.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { UploadForm } from './upload-form.svelte.js';

useMockApi();

beforeEach(() => {
	mockStore.login(MANAGER_EMAIL, MOCK_PASSWORD);
	mockStore.completeMfaLogin(MOCK_TOTP_CODE);
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('treats a 202 whose body read fails as accepted, without asking to try again', async () => {
	server.use(
		http.post('*/api/v1/organizer/events/:code/results-files', () => {
			const body = new ReadableStream<Uint8Array>({
				start(controller) {
					controller.enqueue(new TextEncoder().encode('{"code": "F-'));
					controller.error(new TypeError('The connection dropped.'));
				}
			});
			return new HttpResponse(body, {
				status: 202,
				headers: { 'Content-Type': 'application/json' }
			});
		})
	);
	const form = new UploadForm('E-SEED-0002');
	form.file = new File(['matchType,scoreType\nS,RALLY'], 'r.csv', { type: 'text/csv' });
	form.players13OrOlder = true;
	const outcome = await form.submit({ api: cookieJarApi() });
	expect(outcome.kind).toBe('failed');
	expect(form.formError?.message).toMatch(/no need to send it again/i);
	expect(form.received).toBe(true);
});
