/**
 * Follows the void of a whole upload with fake timers (plan `uploaded-matches`, criteria 10 and 11).
 * The timing, account and error rules are `Poller`'s, which `results-poller.test.ts` covers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { UploadVoid } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { uploadVoid } from './upload-testing.js';
import { VoidPoller } from './void-poller.svelte.js';

const running = (overrides: Partial<UploadVoid> = {}) =>
	uploadVoid({ status: 'running', voided: 1, finishedAt: null, ...overrides });
const finished = uploadVoid();

let read: ReturnType<typeof vi.fn<(file: string) => Promise<UploadVoid | null>>>;
let onfinished: ReturnType<typeof vi.fn<() => void>>;
let poller: VoidPoller;
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
	vi.useFakeTimers();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	read = vi.fn<(file: string) => Promise<UploadVoid | null>>();
	onfinished = vi.fn<() => void>();
	poller = new VoidPoller('F-MOCK-0001', { read, onfinished });
});
afterEach(() => {
	poller.destroy();
	vi.useRealTimers();
	session.reset();
});

describe('VoidPoller', () => {
	it('reads once when no member voided the file', async () => {
		read.mockResolvedValue(null);
		poller.start();
		expect(poller.phase).toBe('loading');
		await settle();
		expect(poller.phase).toBe('settled');
		expect(poller.value).toBeNull();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledExactlyOnceWith('F-MOCK-0001');
		expect(onfinished).not.toHaveBeenCalled();
	});

	it('says nothing of a void that had finished before the page opened', async () => {
		read.mockResolvedValue(finished);
		poller.start();
		await settle();
		expect(poller.value).toEqual(finished);
		expect(onfinished).not.toHaveBeenCalled();
	});

	it('follows a running void until it has finished, and says so once', async () => {
		read.mockResolvedValueOnce(running()).mockResolvedValue(finished);
		poller.start();
		await settle();
		expect(poller.phase).toBe('following');
		expect(onfinished).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1000);
		expect(poller.phase).toBe('settled');
		expect(onfinished).toHaveBeenCalledOnce();
		poller.checkAgain();
		await settle();
		expect(onfinished).toHaveBeenCalledOnce();
	});

	it('shows a new void at once and reads on, also when it has finished by then', async () => {
		read.mockResolvedValueOnce(null).mockResolvedValue(finished);
		poller.start();
		await settle();
		poller.follow(running({ voided: 0 }));
		expect(poller.phase).toBe('following');
		expect(poller.value?.voided).toBe(0);
		await settle();
		expect(poller.value).toEqual(finished);
		expect(onfinished).toHaveBeenCalledOnce();
	});

	it('drops a read that was out when a new void started', async () => {
		let answer: (run: UploadVoid | null) => void = () => {};
		read.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		read.mockResolvedValue(running({ voided: 2 }));
		poller.start();
		poller.follow(running({ voided: 0 }));
		answer(null);
		await settle();
		expect(poller.value?.voided).toBe(2);
	});

	it('stops after 5 minutes, and Check again reads on', async () => {
		read.mockResolvedValue(running());
		poller.start();
		await vi.advanceTimersByTimeAsync(5 * 60_000);
		expect(poller.phase).toBe('stalled');
		read.mockResolvedValue(finished);
		poller.checkAgain();
		await settle();
		expect(onfinished).toHaveBeenCalledOnce();
	});

	it('keeps the last state when a read fails, and reads on after Check again', async () => {
		read
			.mockResolvedValueOnce(running())
			.mockRejectedValueOnce(
				new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
			)
			.mockResolvedValue(finished);
		poller.start();
		await vi.advanceTimersByTimeAsync(1000);
		expect(poller.phase).toBe('error');
		expect(poller.value?.status).toBe('running');
		poller.checkAgain();
		await settle();
		expect(onfinished).toHaveBeenCalledOnce();
	});

	it('forgets the void when the account leaves', async () => {
		read.mockResolvedValue(running());
		poller.start();
		await settle();
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		expect(poller.phase).toBe('idle');
		expect(poller.value).toBeNull();
		await vi.advanceTimersByTimeAsync(60_000);
		expect(read).toHaveBeenCalledOnce();
		expect(onfinished).not.toHaveBeenCalled();
	});
});
