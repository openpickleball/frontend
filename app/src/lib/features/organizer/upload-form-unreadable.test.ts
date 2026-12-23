/**
 * Any failure that was not an API error read "Check your connection, then try
 * again." A file the browser can no longer read must say so on the file field, and a 202 whose
 * body the app can't read means the upload was taken: it must not invite another upload, and
 * goes to the report by the answer's code when there is one.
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

const HEADER = 'matchType,scoreType,event,date';
const posts: string[] = [];
server.events.on('request:start', ({ request }) => {
	if (request.method === 'POST' && request.url.includes('results-files')) posts.push(request.url);
});

function signIn() {
	mockStore.login(MANAGER_EMAIL, MOCK_PASSWORD);
	mockStore.completeMfaLogin(MOCK_TOTP_CODE);
	session.apply({ status: 'signed_in', email: MANAGER_EMAIL });
	session.mfaEnrolled = true;
}

function filled(file: File): UploadForm {
	const form = new UploadForm('E-SEED-0002');
	form.file = file;
	return form;
}

const csv = () => new File([`${HEADER}\nS,RALLY,,2026-10-10`], 'r.csv', { type: 'text/csv' });

const answer202 = (body: object) =>
	server.use(
		http.post('*/api/v1/organizer/events/:code/results-files/preview', () =>
			HttpResponse.json(previewOf({}))
		),
		http.post('*/api/v1/organizer/events/:code/results-files', () =>
			HttpResponse.json(body, { status: 202 })
		)
	);

beforeEach(() => {
	posts.length = 0;
	signIn();
});
afterEach(() => session.reset());

describe('UploadForm when the file or the answer cannot be read', () => {
	it('says the file could not be read, on the file field, and sends nothing', async () => {
		const file = csv();
		Object.defineProperty(file, 'arrayBuffer', {
			value: () => Promise.reject(new DOMException('The file changed.', 'NotReadableError'))
		});
		const form = filled(file);
		const outcome = await form.check({ api: cookieJarApi() });
		expect(outcome.kind).toBe('invalid');
		expect(form.errors.file).toMatch(/couldn't read/i);
		expect(form.errors.file).toMatch(/choose it again/i);
		expect(form.formError).toBeNull();
		expect(posts).toEqual([]);
	});

	it('goes to the report by its code when the 202 body is not readable', async () => {
		answer202({ code: 'F-RAW-0001', status: 'queued' });
		const form = filled(csv());
		const api = cookieJarApi();
		expect(await form.check({ api })).toEqual({ kind: 'review' });
		const outcome = await form.record({ api });
		expect(outcome).toEqual({ kind: 'accepted', code: 'F-RAW-0001' });
		expect(form.formError).toBeNull();
	});

	it('does not ask for another upload when the 202 body has no code', async () => {
		answer202({ status: 'queued' });
		const form = filled(csv());
		const api = cookieJarApi();
		expect(await form.check({ api })).toEqual({ kind: 'review' });
		const outcome = await form.record({ api });
		expect(outcome.kind).toBe('failed');
		expect(form.formError?.message).toBeTruthy();
		expect(form.formError?.message).not.toMatch(/connection|try again|upload it again/i);
	});
});
