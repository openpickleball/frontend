/**
 * Defect F6: a poller that reached done or failed stopped listening for the account leaving, so
 * a finished report stayed on screen after a sign-out or another account signing in. Leaving
 * must clear the report whatever state the poller is in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { ResultsPoller } from './results-poller.svelte.js';
import { sampleResultsFile } from './testing.js';

beforeEach(() => session.apply({ status: 'signed_in', email: 'manager@example.com' }));
afterEach(() => session.reset());

describe('ResultsPoller after the file is checked', () => {
	it.each([
		['done', sampleResultsFile()],
		['failed', sampleResultsFile({ status: 'failed', error: 'bad_header', rows: [] })]
	] as const)('clears a %s report on sign-out', async (status, file) => {
		const poller = new ResultsPoller('F-MOCK-0001', { read: vi.fn(async () => file) });
		poller.start();
		await vi.waitFor(() => expect(poller.status).toBe(status));
		session.apply({ status: 'signed_out' });
		expect(poller.file).toBeNull();
		expect(poller.status).toBe('idle');
	});

	it('clears a done report when another account signs in', async () => {
		const poller = new ResultsPoller('F-MOCK-0001', {
			read: vi.fn(async () => sampleResultsFile())
		});
		poller.start();
		await vi.waitFor(() => expect(poller.status).toBe('done'));
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		expect(poller.file).toBeNull();
	});
});
