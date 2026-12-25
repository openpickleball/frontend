/**
 * The report poller with fake timers: it reads at once, then while the file is pending after
 * 1 s, growing by half each time up to 10 s, stops after 5 minutes pending, on done or failed,
 * on stop, and after three network failures in a row. One read at a time. Leaving the account
 * stops it and clears the report.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { ResultsFile } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { ResultsPoller } from './results-poller.svelte.js';
import { AccountChanged } from './services.js';

function file(overrides: Partial<ResultsFile> = {}): ResultsFile {
	return {
		code: 'F-MOCK-0001',
		event: 'E-SEED-0002',
		status: 'pending',
		error: null,
		recorded: 0,
		duplicates: 0,
		failed: 0,
		gameTarget: 11,
		winBy: 2,
		scoreCap: null,
		location: '',
		createdAt: '2026-11-28T10:00:00Z',
		processedAt: null,
		rows: [],
		...overrides
	};
}

const done = () => file({ status: 'done', recorded: 1, processedAt: '2026-11-28T10:00:05Z' });

const appError = (status: number | null, kind: AppError['kind'], code = 'error') =>
	new AppError({ kind, status, code, message: 'x', fields: {} });

const network = () => appError(null, 'network', 'network');

let read: ReturnType<typeof vi.fn<(code: string) => Promise<ResultsFile>>>;
let poller: ResultsPoller;

/** Lets the promise of a read settle, without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
	vi.useFakeTimers();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	read = vi.fn<(code: string) => Promise<ResultsFile>>();
	poller = new ResultsPoller('F-MOCK-0001', { read });
});

afterEach(() => {
	poller.stop();
	vi.useRealTimers();
	session.reset();
});

describe('ResultsPoller', () => {
	it('reads at once and stops on done', async () => {
		read.mockResolvedValue(done());
		poller.start();
		expect(poller.status).toBe('loading');
		await settle();
		expect(read).toHaveBeenCalledOnce();
		expect(read).toHaveBeenCalledWith('F-MOCK-0001');
		expect(poller.status).toBe('done');
		expect(poller.file?.recorded).toBe(1);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
	});

	it('stops on a file that failed as a whole', async () => {
		read.mockResolvedValue(file({ status: 'failed', error: 'bad_header' }));
		poller.start();
		await settle();
		expect(poller.status).toBe('failed');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
	});

	it('reads again after 1 s, growing by half each time, up to 10 s', async () => {
		read.mockResolvedValue(file());
		poller.start();
		await settle();
		expect(poller.status).toBe('pending');
		const expected = [1000, 1500, 2250, 3375, 5063, 7594, 10_000, 10_000];
		for (const [index, delay] of expected.entries()) {
			await vi.advanceTimersByTimeAsync(delay - 1);
			expect(read, `before read ${index + 2}`).toHaveBeenCalledTimes(index + 1);
			await vi.advanceTimersByTimeAsync(1);
			expect(read, `read ${index + 2}`).toHaveBeenCalledTimes(index + 2);
		}
	});

	it('goes from pending to done', async () => {
		read.mockResolvedValueOnce(file()).mockResolvedValueOnce(done());
		poller.start();
		await settle();
		expect(poller.status).toBe('pending');
		await vi.advanceTimersByTimeAsync(1000);
		expect(poller.status).toBe('done');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('stops after 5 minutes pending, and Check again starts over', async () => {
		read.mockResolvedValue(file());
		poller.start();
		await vi.advanceTimersByTimeAsync(5 * 60_000);
		expect(poller.status).toBe('stalled');
		const reads = read.mock.calls.length;
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(reads);
		expect(poller.file?.status).toBe('pending');

		read.mockResolvedValue(done());
		poller.checkAgain();
		await settle();
		expect(read).toHaveBeenCalledTimes(reads + 1);
		expect(poller.status).toBe('done');
	});

	it('Check again reads after 1 s again, not after the last delay', async () => {
		read.mockResolvedValue(file());
		poller.start();
		await vi.advanceTimersByTimeAsync(5 * 60_000);
		poller.checkAgain();
		await settle();
		const reads = read.mock.calls.length;
		await vi.advanceTimersByTimeAsync(1000);
		expect(read).toHaveBeenCalledTimes(reads + 1);
	});

	it('keeps trying through two network failures, and gives up on the third', async () => {
		read
			.mockRejectedValueOnce(network())
			.mockRejectedValueOnce(network())
			.mockResolvedValueOnce(file())
			.mockRejectedValue(network());
		poller.start();
		await settle();
		expect(poller.status).toBe('loading');
		await vi.advanceTimersByTimeAsync(1000);
		await vi.advanceTimersByTimeAsync(1500);
		expect(poller.status).toBe('pending');
		// The success reset the count: three more in a row are needed.
		await vi.advanceTimersByTimeAsync(2250);
		await vi.advanceTimersByTimeAsync(3375);
		expect(poller.status).toBe('pending');
		await vi.advanceTimersByTimeAsync(5063);
		expect(poller.status).toBe('error');
		expect(poller.error?.kind).toBe('network');
		const reads = read.mock.calls.length;
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(reads);
	});

	it('Try again after an error starts over', async () => {
		read.mockRejectedValue(network());
		poller.start();
		await vi.advanceTimersByTimeAsync(10_000);
		expect(poller.status).toBe('error');
		read.mockResolvedValue(done());
		poller.checkAgain();
		await settle();
		expect(poller.status).toBe('done');
	});

	it.each([
		[404, 'not_found', 'not_found', 'not_found'],
		[403, 'forbidden', 'mfa_required', 'mfa'],
		[500, 'server', 'error', 'error']
	] as const)('stops at once on a %i (%s)', async (status, kind, code, expected) => {
		read.mockRejectedValue(appError(status, kind, code));
		poller.start();
		await settle();
		expect(poller.status).toBe(expected);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
	});

	it('sends one read at a time', async () => {
		let answer: (value: ResultsFile) => void = () => undefined;
		read.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		poller.start();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
		poller.checkAgain();
		await settle();
		expect(read).toHaveBeenCalledOnce();
		answer(file());
		await settle();
		await vi.advanceTimersByTimeAsync(1000);
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('stops when it is stopped, and drops a read still on its way', async () => {
		let answer: (value: ResultsFile) => void = () => undefined;
		read.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		poller.start();
		poller.stop();
		answer(done());
		await settle();
		expect(poller.file).toBeNull();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
	});

	it('stops and clears the report on sign-out, with no further read', async () => {
		read.mockResolvedValue(file({ rows: [] }));
		poller.start();
		await settle();
		expect(poller.file).not.toBeNull();
		session.apply({ status: 'signed_out' });
		expect(poller.file).toBeNull();
		expect(poller.status).toBe('idle');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
	});

	it('stops and clears the report when another account signs in while a read is pending', async () => {
		let answer: (value: ResultsFile) => void = () => undefined;
		read
			.mockResolvedValueOnce(file())
			.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		poller.start();
		await vi.advanceTimersByTimeAsync(1000);
		expect(read).toHaveBeenCalledTimes(2);
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		answer(done());
		await settle();
		expect(poller.file).toBeNull();
		expect(poller.status).toBe('idle');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('takes AccountChanged as leaving: it clears the report and stops', async () => {
		read.mockResolvedValueOnce(file()).mockRejectedValueOnce(new AccountChanged());
		poller.start();
		await vi.advanceTimersByTimeAsync(1000);
		expect(poller.file).toBeNull();
		expect(poller.status).toBe('idle');
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledTimes(2);
	});
});
