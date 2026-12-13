import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { HeadToHeadView, type HeadToHeadFetcher } from './partner-stats.svelte.js';
import { ownPlayerCode } from './player-profile.svelte.js';
import type { HeadToHead } from './types.js';

// Review round 1, finding 3: when your own player could not be read (offline, a 5xx, a 429), the
// Head-to-head went idle with no alert and no Try again. A failed read is a failure. Made-up
// players and records.

const VIEWER = buildCode('player', '4RWN8TQ');
const PROFILE = buildCode('player', '9HJD3XK');
const viewerCode = (() => {
	const parsed = parsePlayerCode(VIEWER);
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value as PlayerCode;
})();

const RECORD: HeadToHead = {
	opponent: { code: PROFILE, displayName: 'Oren Quill' },
	overall: { matchesPlayed: 1, wins: 1, losses: 0 },
	singles: { matchesPlayed: 1, wins: 1, losses: 0 },
	doubles: { matchesPlayed: 0, wins: 0, losses: 0 }
};

const failure = (kind: AppError['kind'], status: number) =>
	new AppError({ kind, status, code: kind, message: 'Failed.', fields: {} });

describe('HeadToHeadView when your own player does not load', () => {
	it.each([
		['offline', failure('network', 0), 'network'],
		['a fault on our side', failure('server', 500), 'server'],
		['too many requests', failure('throttled', 429), 'throttled'],
		['a failure that is not an AppError', new Error('bad json'), 'server']
	] as const)(
		'is an error with its kind for %s, and asks for no record',
		async (_, error, kind) => {
			const fetch = vi.fn<HeadToHeadFetcher>(async () => RECORD);
			const view = new HeadToHeadView({
				viewer: async () => {
					throw error;
				},
				fetch
			});
			await expect(view.load(PROFILE)).resolves.toBe(true);
			expect(view.status).toBe('error');
			expect(view.errorKind).toBe(kind);
			expect(view.viewer).toBeNull();
			expect(fetch).not.toHaveBeenCalled();
		}
	);

	it('reads your player again on retry(), then the record', async () => {
		const viewer = vi
			.fn<() => Promise<string | null>>()
			.mockRejectedValueOnce(failure('network', 0))
			.mockResolvedValue(VIEWER);
		const fetch = vi.fn<HeadToHeadFetcher>(async () => RECORD);
		const view = new HeadToHeadView({ viewer, fetch });
		await view.load(PROFILE);
		expect(view.status).toBe('error');
		await expect(view.retry()).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.errorKind).toBeNull();
		expect(view.viewer).toBe(VIEWER);
		expect(viewer).toHaveBeenCalledTimes(2);
		expect(fetch).toHaveBeenCalledWith(VIEWER, PROFILE);
	});

	it('clears the code it read for as soon as a new load starts', async () => {
		let answer!: (code: string | null) => void;
		const viewer = vi
			.fn<() => Promise<string | null>>()
			.mockResolvedValueOnce(VIEWER)
			.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
		const view = new HeadToHeadView({ viewer, fetch: async () => RECORD });
		await view.load(PROFILE);
		expect(view.viewer).toBe(VIEWER);
		const loading = view.load(PROFILE);
		expect(view.viewer).toBeNull();
		answer(VIEWER);
		await loading;
		expect(view.viewer).toBe(VIEWER);
	});
});

describe('ownPlayerCode', () => {
	it('gives the code already known, with no read', async () => {
		const read = vi.fn(async () => 'none' as const);
		await expect(ownPlayerCode(VIEWER, read)).resolves.toBe(VIEWER);
		expect(read).not.toHaveBeenCalled();
	});

	it('reads your player when no code is known', async () => {
		await expect(
			ownPlayerCode(null, async () => ({
				code: viewerCode,
				displayName: 'Tamsin Vale',
				firstName: 'Tamsin',
				division: null,
				city: '',
				region: '',
				picture: null
			}))
		).resolves.toBe(VIEWER);
	});

	it('is null for an account with no player', async () => {
		await expect(ownPlayerCode(null, async () => 'none' as const)).resolves.toBeNull();
	});

	it('throws when the read fails, so the section can say so', async () => {
		const error = failure('network', 0);
		await expect(
			ownPlayerCode(null, async () => {
				throw error;
			})
		).rejects.toBe(error);
	});
});
