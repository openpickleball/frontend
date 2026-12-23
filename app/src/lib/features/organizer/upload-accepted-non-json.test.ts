/**
 * Service: A 202 whose body is not JSON (a proxy's page, a cut-off body) failed
 * inside the client before the app could see it was a 202, so the form said to try again though
 * the backend took the file. Any 202 is an accepted upload.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { MANAGER_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { previewOf } from './review-testing.js';
import { UploadForm } from './upload-form.svelte.js';

useMockApi();

beforeEach(() => {
	mockStore.login(MANAGER_EMAIL, MOCK_PASSWORD);
	mockStore.completeMfaLogin(MOCK_TOTP_CODE);
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

function filled(): UploadForm {
	const form = new UploadForm('E-SEED-0002');
	form.file = new File(['matchType,scoreType\nS,RALLY'], 'r.csv', { type: 'text/csv' });
	return form;
}

describe('UploadForm with a 202 that is not JSON', () => {
	it.each([
		['an HTML page', '<!doctype html><p>Accepted</p>', 'text/html'],
		['a cut-off JSON body', '{"code": "F-RAW-0', 'application/json']
	])('treats %s as accepted, without asking to try again', async (_name, body, type) => {
		server.use(
			http.post('*/api/v1/organizer/events/:code/results-files/preview', () =>
				HttpResponse.json(previewOf({}))
			),
			http.post(
				'*/api/v1/organizer/events/:code/results-files',
				() => new HttpResponse(body, { status: 202, headers: { 'Content-Type': type } })
			)
		);
		const form = filled();
		const api = cookieJarApi();
		expect(await form.check({ api })).toEqual({ kind: 'review' });
		const outcome = await form.record({ api });
		expect(outcome.kind).toBe('failed');
		expect(form.formError?.message).toBeTruthy();
		expect(form.formError?.message).not.toMatch(/connection|try again|upload it again/i);
		expect(form.formError?.message).toMatch(/no need to send it again/i);
	});
});
