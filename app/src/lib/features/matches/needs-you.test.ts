import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { MatchCache } from './cache.svelte.js';
import { NeedsYouView } from './needs-you.svelte.js';
import * as services from './services.js';
import { TAMSIN, viewerMatch } from './testing.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	listMyMatches: vi.fn(),
	listMyHolds: vi.fn()
}));
const mocked = vi.mocked(services);

const code = (n: number) => buildCode('match', String(n).padStart(11, '0')) as MatchCode;

let cache: MatchCache;
let view: NeedsYouView;

beforeEach(() => {
	cache = new MatchCache();
	cache.setOwnerSource(() => TAMSIN);
	view = new NeedsYouView(cache);
});

afterEach(() => vi.resetAllMocks());

describe('NeedsYouView', () => {
	it("reads the backend's show=needs-you in full, oldest first, and nothing else", async () => {
		const newer = viewerMatch({}, { code: code(1), playedOn: '2026-11-20' });
		const older = viewerMatch(
			{ a: true, decision: 'confirm' },
			{ code: code(2), playedOn: '2026-11-02', status: 'confirmed', viewerState: 'needs-you' }
		);
		const oldest = viewerMatch({}, { code: code(3), playedOn: '2026-10-01' });
		const pages = [[newer, older], [oldest]];
		mocked.listMyMatches.mockImplementation(async (_states, offset, options) => {
			const items = pages[offset === 0 ? 0 : 1];
			options?.cache?.rememberAll(items);
			return { items, count: 3 };
		});

		await view.load();

		expect(view.status).toBe('ready');
		expect(view.matches.map((match) => match.code)).toEqual([code(3), code(2), code(1)]);
		expect(view.count).toBe(3);
		expect(mocked.listMyMatches).toHaveBeenNthCalledWith(1, ['needs-you'], 0, {
			limit: 100,
			cache
		});
		expect(mocked.listMyMatches).toHaveBeenNthCalledWith(2, ['needs-you'], 2, {
			limit: 100,
			cache
		});
		expect(mocked.listMyHolds).not.toHaveBeenCalled();
	});

	it('keeps only the matches whose cached viewer_state is still needs-you', async () => {
		const toConfirm = viewerMatch({}, { code: code(1) });
		const toVouch = viewerMatch(
			{ a: true },
			{ code: code(2), status: 'confirmed', viewerState: 'needs-you' }
		);
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			options?.cache?.rememberAll([toConfirm, toVouch]);
			return { items: [toConfirm, toVouch], count: 2 };
		});
		await view.load();
		expect(view.count).toBe(2);

		// A confirm caches the match the API answers with: her team confirmed, so it waits.
		cache.remember({
			...toConfirm,
			confirmedBySide: { a: true, b: false },
			viewerState: 'waiting'
		});
		expect(view.matches.map((match) => match.code)).toEqual([code(2)]);

		// A vouch on the held match: now On hold.
		cache.remember({ ...toVouch, viewerState: 'on-hold' });
		expect(view.count).toBe(0);
	});

	it('drops a confirmed report once her team confirms it', async () => {
		const report = viewerMatch(
			{ b: true },
			{ code: code(1), status: 'confirmed', viewerState: 'needs-you' }
		);
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			options?.cache?.rememberAll([report]);
			return { items: [report], count: 1 };
		});
		await view.load();
		expect(view.count).toBe(1);

		cache.remember({
			...report,
			confirmedBySide: { a: true, b: true },
			viewerState: 'confirmed'
		});
		expect(view.count).toBe(0);
	});

	it('trusts viewer_state over the match fields, so its rows carry a Needs you tag', async () => {
		// Pending, and her team has not confirmed, but the backend says Disputed (ADR 0100).
		const disputed = viewerMatch({}, { code: code(1), viewerState: 'disputed' });
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			options?.cache?.rememberAll([disputed]);
			return { items: [disputed], count: 1 };
		});
		await view.load();
		expect(view.count).toBe(0);
	});

	it('stops at the page cap when the count never ends', async () => {
		let next = 0;
		mocked.listMyMatches.mockImplementation(async (_states, _offset, options) => {
			const item = viewerMatch({}, { code: code(++next) });
			options?.cache?.rememberAll([item]);
			return { items: [item], count: 1_000_000 };
		});
		await view.load();
		expect(mocked.listMyMatches).toHaveBeenCalledTimes(10);
		expect(view.count).toBe(10);
	});

	it('says why the read failed, and keeps no list', async () => {
		const down = new Error('down');
		mocked.listMyMatches.mockRejectedValue(down);
		await view.load();
		expect(view.status).toBe('error');
		expect(view.error).toBe(down);
		expect(view.errorKind).toBe('server');
		expect(view.count).toBe(0);
	});
});
