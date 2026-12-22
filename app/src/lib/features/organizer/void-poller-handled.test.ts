/**
 * What a finished void changed was worked out from what the page happened to see before: a void
 * that was over by the time the app read of it said nothing. Each finished void now counts once,
 * except the one that the very first read finds.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { UploadVoid } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { uploadVoid } from './upload-testing.js';
import { VoidPoller } from './void-poller.svelte.js';

const finished = uploadVoid();
const later = uploadVoid({ createdAt: '2026-12-13T12:00:00Z' });
const failure = () =>
	new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });

let read: ReturnType<typeof vi.fn<(file: string) => Promise<UploadVoid | null>>>;
let onfinished: ReturnType<typeof vi.fn<() => void>>;
let poller: VoidPoller;
const settle = () => vi.advanceTimersByTimeAsync(0);
async function readAgain() {
	poller.checkAgain();
	await settle();
}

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

it('says once that a void is over which the page never saw running', async () => {
	read.mockResolvedValueOnce(null).mockResolvedValue(finished);
	poller.start();
	await settle();
	await readAgain();
	expect(onfinished).toHaveBeenCalledOnce();
	await readAgain();
	expect(onfinished).toHaveBeenCalledOnce();
});

it('says so for a void first read after a failed read', async () => {
	read.mockRejectedValueOnce(failure()).mockResolvedValue(finished);
	poller.start();
	await settle();
	await readAgain();
	expect(onfinished).toHaveBeenCalledOnce();
});

it('says nothing of the void that the first read found, and says so for a later one', async () => {
	read.mockResolvedValueOnce(finished).mockResolvedValueOnce(finished).mockResolvedValue(later);
	poller.start();
	await settle();
	await readAgain();
	expect(onfinished).not.toHaveBeenCalled();
	await readAgain();
	expect(onfinished).toHaveBeenCalledOnce();
});

it('says so for a void that was over when it was followed, also when the next read fails', async () => {
	read.mockResolvedValueOnce(null).mockRejectedValueOnce(failure()).mockResolvedValue(finished);
	poller.start();
	await settle();
	poller.follow(finished);
	await settle();
	expect(onfinished).toHaveBeenCalledOnce();
	await readAgain();
	expect(onfinished).toHaveBeenCalledOnce();
});
