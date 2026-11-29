/**
 * Defect F12: Check again, or Try again, with a pending file held left "stalled" or "error" on
 * screen until the answer came. The poller must show that it is checking as soon as it starts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { ResultsFile } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { ResultsPoller } from './results-poller.svelte.js';
import { pendingFile } from './testing.js';

beforeEach(() => {
	vi.useFakeTimers();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
});
afterEach(() => {
	vi.useRealTimers();
	session.reset();
});

const network = () =>
	new AppError({ kind: 'network', status: null, code: 'network', message: 'x', fields: {} });

describe('ResultsPoller starting over with a pending file held', () => {
	it('is pending again at once after Check again on a stalled file', async () => {
		const read = vi.fn<(code: string) => Promise<ResultsFile>>(async () => pendingFile());
		const poller = new ResultsPoller('F-MOCK-0001', { read });
		poller.start();
		await vi.advanceTimersByTimeAsync(5 * 60_000);
		expect(poller.status).toBe('stalled');
		read.mockImplementation(() => new Promise(() => undefined));
		poller.checkAgain();
		expect(poller.status).toBe('pending');
		poller.destroy();
	});

	it('is pending again at once after Try again on an error', async () => {
		const read = vi.fn<(code: string) => Promise<ResultsFile>>();
		read.mockResolvedValueOnce(pendingFile()).mockRejectedValue(network());
		const poller = new ResultsPoller('F-MOCK-0001', { read });
		poller.start();
		await vi.advanceTimersByTimeAsync(10_000);
		expect(poller.status).toBe('error');
		read.mockImplementation(() => new Promise(() => undefined));
		poller.checkAgain();
		expect(poller.status).toBe('pending');
		poller.destroy();
	});
});
