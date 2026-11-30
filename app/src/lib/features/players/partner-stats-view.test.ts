import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import {
	HeadToHeadView,
	PartnerStatsView,
	type HeadToHeadFetcher,
	type PartnerStatsFetcher
} from './partner-stats.svelte.js';
import type { HeadToHead, PartnerStats, ProfileSection } from './types.js';

// Made-up players and records.
const VIEWER = buildCode('player', '4RWN8TQ');
const CODE_A = buildCode('player', '9HJD3XK');
const CODE_B = buildCode('player', 'T6BZ0NQ');

function partners(played: number): PartnerStats {
	return {
		partners: [
			{
				partner: { code: CODE_B, displayName: 'Kit Ashdown' },
				matchesPlayed: played,
				wins: 1,
				losses: 0
			}
		]
	};
}

function headToHead(played: number): HeadToHead {
	const record = { matchesPlayed: played, wins: 1, losses: 0 };
	return {
		opponent: { code: CODE_A, displayName: 'Oren Quill' },
		overall: record,
		singles: { matchesPlayed: 0, wins: 0, losses: 0 },
		doubles: record
	};
}

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

describe('PartnerStatsView', () => {
	it('loads the partners for a code', async () => {
		const asked: string[] = [];
		const view = new PartnerStatsView(async (code) => {
			asked.push(code);
			return partners(3);
		});
		expect(view.status).toBe('idle');
		const loading = view.load(CODE_A);
		expect(view.status).toBe('loading');
		await expect(loading).resolves.toBe(true);
		expect(asked).toEqual([CODE_A]);
		expect(view.status).toBe('ready');
		expect(view.stats?.partners[0].matchesPlayed).toBe(3);
		expect(view.errorKind).toBeNull();
	});

	it('is hidden, with no partners and no error, on a 404', async () => {
		const view = new PartnerStatsView(async () => null);
		await view.load(CODE_A);
		expect(view.status).toBe('hidden');
		expect(view.stats).toBeNull();
		expect(view.errorKind).toBeNull();
	});

	it('keeps why it failed, and takes a failure that is not an AppError as ours', async () => {
		const offline = new PartnerStatsView(async () => {
			throw failure('network');
		});
		await expect(offline.load(CODE_A)).resolves.toBe(true);
		expect(offline.status).toBe('error');
		expect(offline.errorKind).toBe('network');
		const broken = new PartnerStatsView(async () => {
			throw new Error('bad json');
		});
		await broken.load(CODE_A);
		expect(broken.errorKind).toBe('server');
	});

	it('drops a late answer and a late failure for an earlier code', async () => {
		const first = deferred<PartnerStats | null>();
		const view = new PartnerStatsView((code) =>
			code === CODE_A ? first.promise : Promise.resolve(partners(9))
		);
		const old = view.load(CODE_A);
		await view.load(CODE_B);
		first.reject(failure());
		await expect(old).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.stats?.partners[0].matchesPlayed).toBe(9);
	});

	it('drops an answer that lands after cancel()', async () => {
		const answer = deferred<PartnerStats | null>();
		const view = new PartnerStatsView(() => answer.promise);
		const loading = view.load(CODE_A);
		view.cancel();
		answer.resolve(partners(1));
		await expect(loading).resolves.toBe(false);
		expect(view.stats).toBeNull();
	});

	it('loads the same code again on retry()', async () => {
		let calls = 0;
		const view = new PartnerStatsView(async () => {
			calls++;
			if (calls === 1) throw failure();
			return partners(2);
		});
		await view.load(CODE_A);
		expect(view.status).toBe('error');
		await expect(view.retry()).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.errorKind).toBeNull();
		expect(calls).toBe(2);
	});

	it('has nothing to retry before a load', async () => {
		const view = new PartnerStatsView(async () => partners(1));
		await expect(view.retry()).resolves.toBe(false);
		expect(view.status).toBe('idle');
	});

	it('fits a profile section', () => {
		const section: ProfileSection = new PartnerStatsView(
			(async () => null) satisfies PartnerStatsFetcher
		);
		expect(typeof section.load).toBe('function');
	});
});

describe('HeadToHeadView', () => {
	function view(
		fetch: HeadToHeadFetcher,
		viewer: () => Promise<string | null> = async () => VIEWER
	) {
		return new HeadToHeadView({ fetch, viewer });
	}

	it("loads the viewer's record against the profile's player", async () => {
		const asked: [string, string][] = [];
		const h2h = view(async (code, opponent) => {
			asked.push([code, opponent]);
			return headToHead(4);
		});
		expect(h2h.status).toBe('idle');
		const loading = h2h.load(CODE_A);
		expect(h2h.status).toBe('loading');
		await expect(loading).resolves.toBe(true);
		expect(asked).toEqual([[VIEWER, CODE_A]]);
		expect(h2h.status).toBe('ready');
		expect(h2h.viewer).toBe(VIEWER);
		expect(h2h.record?.doubles.matchesPlayed).toBe(4);
	});

	it('makes no request on your own profile, whatever the case of the code', async () => {
		const asked: string[] = [];
		const h2h = view(async (_, opponent) => {
			asked.push(opponent);
			return headToHead(1);
		});
		await expect(h2h.load(VIEWER.toLowerCase())).resolves.toBe(true);
		expect(h2h.status).toBe('idle');
		expect(h2h.record).toBeNull();
		expect(asked).toEqual([]);
	});

	it('makes no request when the viewer has no player', async () => {
		const asked: string[] = [];
		const h2h = view(
			async (_, opponent) => {
				asked.push(opponent);
				return headToHead(1);
			},
			async () => null
		);
		await expect(h2h.load(CODE_A)).resolves.toBe(true);
		expect(h2h.status).toBe('idle');
		expect(h2h.viewer).toBeNull();
		expect(asked).toEqual([]);
	});

	it('makes no request for a code that does not parse', async () => {
		const asked: string[] = [];
		const h2h = view(async (_, opponent) => {
			asked.push(opponent);
			return headToHead(1);
		});
		await h2h.load('P-AAAA-AAAA');
		expect(h2h.status).toBe('idle');
		expect(asked).toEqual([]);
	});

	it('sends the parsed code, not the code as typed', async () => {
		const asked: string[] = [];
		const h2h = view(async (_, opponent) => {
			asked.push(opponent);
			return headToHead(1);
		});
		await h2h.load(CODE_A.toLowerCase());
		expect(asked).toEqual([CODE_A]);
	});

	it('is hidden on a 404', async () => {
		const h2h = view(async () => null);
		await h2h.load(CODE_A);
		expect(h2h.status).toBe('hidden');
		expect(h2h.record).toBeNull();
	});

	it('keeps why it failed', async () => {
		const h2h = view(async () => {
			throw failure('throttled');
		});
		await expect(h2h.load(CODE_A)).resolves.toBe(true);
		expect(h2h.status).toBe('error');
		expect(h2h.errorKind).toBe('throttled');
	});

	it('drops a late answer for an earlier code', async () => {
		const first = deferred<HeadToHead | null>();
		const h2h = view((_, opponent) =>
			opponent === CODE_A ? first.promise : Promise.resolve(headToHead(9))
		);
		const old = h2h.load(CODE_A);
		await h2h.load(CODE_B);
		first.resolve(headToHead(1));
		await expect(old).resolves.toBe(false);
		expect(h2h.record?.doubles.matchesPlayed).toBe(9);
	});

	it('drops a load still waiting on the viewer when a later load or cancel() comes', async () => {
		const who = deferred<string | null>();
		const asked: string[] = [];
		const h2h = view(
			async (_, opponent) => {
				asked.push(opponent);
				return headToHead(1);
			},
			() => who.promise
		);
		const old = h2h.load(CODE_A);
		h2h.cancel();
		who.resolve(VIEWER);
		await expect(old).resolves.toBe(false);
		expect(asked).toEqual([]);
		expect(h2h.record).toBeNull();
	});

	it('loads the same code again on retry()', async () => {
		let calls = 0;
		const h2h = view(async () => {
			calls++;
			if (calls === 1) throw failure();
			return headToHead(2);
		});
		await h2h.load(CODE_A);
		expect(h2h.status).toBe('error');
		await expect(h2h.retry()).resolves.toBe(true);
		expect(h2h.status).toBe('ready');
		expect(calls).toBe(2);
	});

	it('fits a profile section', () => {
		const section: ProfileSection = view(async () => null);
		expect(typeof section.cancel).toBe('function');
	});
});
