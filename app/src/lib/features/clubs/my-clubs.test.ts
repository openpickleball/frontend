/** The clubs the signed-in player is in, for Home (frontend#993). Made-up clubs only. */
import { describe, expect, it } from 'vitest';
import { AGREEMENTS_REQUIRED } from '#lib/api/index.js';
import type { ProfileSection } from '#lib/features/players/index.js';
import { ALDER_MINE, OSIER_MINE, deferred, offline, refusal } from './components/clubs-testing.js';
import { MyClubs } from './my-clubs.svelte.js';
import type { MyClub } from './memberships.js';

const OWN = 'P-TEST-0001';
const OTHER = 'P-TEST-0002';

/** A `MyClubs` whose reads the test answers one by one. */
function held() {
	const reads: ReturnType<typeof deferred<MyClub[]>>[] = [];
	const clubs = new MyClubs(() => {
		const read = deferred<MyClub[]>();
		reads.push(read);
		return read.promise;
	});
	return { clubs, reads };
}

async function failed(error: unknown = offline()) {
	const made = held();
	const loading = made.clubs.load(OWN);
	made.reads[0].reject(error);
	await loading;
	return made;
}

describe('MyClubs', () => {
	it('loads the clubs in the order sent', async () => {
		const { clubs, reads } = held();
		const section: ProfileSection = clubs;
		expect(clubs.status).toBe('idle');
		const loading = section.load(OWN);
		expect(clubs.status).toBe('loading');
		reads[0].resolve([OSIER_MINE, ALDER_MINE]);
		await loading;
		expect(clubs.status).toBe('ready');
		expect(clubs.clubs).toEqual([OSIER_MINE, ALDER_MINE]);
	});

	it('reads nothing for no code, and clears what it had', async () => {
		const { clubs, reads } = held();
		const loading = clubs.load(OWN);
		reads[0].resolve([OSIER_MINE]);
		await loading;
		await clubs.load(null);
		expect(reads).toHaveLength(1);
		expect(clubs.status).toBe('idle');
		expect(clubs.clubs).toEqual([]);
	});

	it('keeps why a read failed, and never rejects', async () => {
		const { clubs } = await failed();
		expect(clubs.status).toBe('error');
		expect(clubs.errorKind).toBe('network');
		expect(clubs.held).toBe(false);
		expect(clubs.clubs).toEqual([]);
		expect((await failed(new Error('unreadable'))).clubs.errorKind).toBe('server');
	});

	it('knows when the updated terms held the read', async () => {
		const error = refusal({ kind: 'forbidden', status: 403, code: AGREEMENTS_REQUIRED });
		const { clubs, reads } = await failed(error);
		expect(clubs.held).toBe(true);
		const again = clubs.retry();
		reads[1].reject(offline());
		await again;
		expect(clubs.held).toBe(false);
	});

	it('has something to show with a club, or after a failure', async () => {
		const { clubs, reads } = held();
		const first = clubs.load(OWN);
		expect(clubs.shown).toBe(false);
		reads[0].resolve([]);
		await first;
		expect(clubs.shown).toBe(false);
		const second = clubs.load(OWN);
		reads[1].resolve([OSIER_MINE]);
		await second;
		expect(clubs.shown).toBe(true);
		expect((await failed()).clubs.shown).toBe(true);
	});

	it('drops an answer for an earlier player', async () => {
		const { clubs, reads } = held();
		const first = clubs.load(OWN);
		const second = clubs.load(OTHER);
		reads[1].resolve([ALDER_MINE]);
		await second;
		reads[0].resolve([OSIER_MINE]);
		await first;
		expect(clubs.clubs).toEqual([ALDER_MINE]);
	});

	it('drops a failure for an earlier player', async () => {
		const { clubs, reads } = held();
		const first = clubs.load(OWN);
		const second = clubs.load(OTHER);
		reads[0].reject(offline());
		await first;
		expect(clubs.status).toBe('loading');
		reads[1].resolve([]);
		await second;
		expect(clubs.status).toBe('ready');
	});

	it('drops an answer that lands after cancel', async () => {
		const { clubs, reads } = held();
		const loading = clubs.load(OWN);
		clubs.cancel();
		reads[0].resolve([OSIER_MINE]);
		await loading;
		expect(clubs.clubs).toEqual([]);
	});

	it('keeps the failure during a retry, until the clubs are in', async () => {
		const { clubs, reads } = await failed();
		const again = clubs.retry();
		expect(clubs.status).toBe('error');
		expect(clubs.errorKind).toBe('network');
		reads[1].resolve([OSIER_MINE]);
		expect(await again).toBe(true);
		expect(clubs.status).toBe('ready');
		expect(clubs.errorKind).toBeNull();
		expect(clubs.clubs).toEqual([OSIER_MINE]);
	});

	it('says why a retry failed', async () => {
		const { clubs, reads } = await failed();
		const again = clubs.retry();
		reads[1].reject(refusal());
		expect(await again).toBe(true);
		expect(clubs.status).toBe('error');
		expect(clubs.errorKind).toBe('server');
	});

	it('resolves a retry false once it was dropped, and with no player', async () => {
		const { clubs, reads } = await failed();
		const again = clubs.retry();
		clubs.cancel();
		reads[1].resolve([OSIER_MINE]);
		expect(await again).toBe(false);
		expect(clubs.status).toBe('error');
		await clubs.load(null);
		expect(await clubs.retry()).toBe(false);
		expect(reads).toHaveLength(2);
	});
});
