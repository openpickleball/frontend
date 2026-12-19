/**
 * The mock of possible duplicate holds on an organizer's Event matches (plan
 * `organizer-held-matches`, criterion 8): `GET me/matches/holds` and `POST matches/{code}/vouch`
 * for a member who may settle the match, and what settling its dispute does to the hold.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { buildCode } from '../domain/codes';
import {
	EVENT_MATCH,
	LARKSPUR,
	MANAGER_EMAIL,
	ORGANIZER_EMAIL,
	PLAYERS,
	VERIFIED_EMAIL
} from './fixtures';
import { createMockStore, type MockMatch, type MockStore } from './store';

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;

let store: MockStore;
let match: MockMatch;

beforeEach(() => {
	store = createMockStore();
	match = store.matchByCode(buildCode('match', EVENT_MATCH))!;
	match.hold = { vouched: [], otherVouched: false };
});

const holds = (email: string) =>
	store.listMyHolds(email, 20, 0).items.map((h) => [h.match.code, h.vouched]);

describe("the holds of an organizer's Event matches", () => {
	it('lists them for a member who may settle the match, with no player of their own', () => {
		expect(store.playerOfAccount(MANAGER_EMAIL)).toBeUndefined();
		expect(holds(MANAGER_EMAIL)).toEqual([[match.code, false]]);
	});

	it('lists none for a member without two-factor', () => {
		expect(holds(ORGANIZER_EMAIL)).toEqual([]);
		expect(store.vouch(ORGANIZER_EMAIL, match.code)).toEqual({ ok: false, kind: 'not_found' });
	});

	it('lists none for a member who plays in the match', () => {
		store.turnOnTwoFactor(VERIFIED_EMAIL);
		store.accountByEmail(VERIFIED_EMAIL)!.organizers = [
			...store.accountByEmail(MANAGER_EMAIL)!.organizers!
		];
		expect(match.event?.organizer).toBe(LARKSPUR);
		expect(holds(VERIFIED_EMAIL).map(([listed]) => listed)).not.toContain(match.code);
		expect(store.vouch(VERIFIED_EMAIL, match.code)).toEqual({ ok: false, kind: 'not_found' });
	});

	it("keeps the hold after the member's vouch while the other match waits, and says so", () => {
		expect(store.vouch(MANAGER_EMAIL, match.code).ok).toBe(true);
		expect(store.vouch(MANAGER_EMAIL, match.code).ok).toBe(true);
		expect(match.hold).toEqual({ vouched: ['organizer'], otherVouched: false });
		expect(holds(MANAGER_EMAIL)).toEqual([[match.code, true]]);
	});

	it("ends the hold with the member's vouch once the other match is vouched for", () => {
		match.hold = { vouched: [], otherVouched: true };
		expect(store.vouch(MANAGER_EMAIL, match.code).ok).toBe(true);
		expect(match.hold).toBeUndefined();
		expect(holds(MANAGER_EMAIL)).toEqual([]);
		expect(store.vouch(MANAGER_EMAIL, match.code)).toEqual({ ok: false, kind: 'conflict' });
	});

	it('drops the hold when the dispute is settled as voided', () => {
		store.resolveDispute(MANAGER_EMAIL, match.code, 'voided');
		expect(match.hold).toBeUndefined();
		expect(holds(MANAGER_EMAIL)).toEqual([]);
	});
});

describe('a correction of a held match', () => {
	const correct = (playedOn: string) => {
		const result = store.correctDisputedMatch(MANAGER_EMAIL, match.code, {
			format: 'doubles',
			played_on: playedOn,
			team_a: [code('tamsin'), code('rosa')],
			team_b: [code('oren'), code('nell')],
			games: [
				{ team_a: 11, team_b: 5 },
				{ team_a: 11, team_b: 9 }
			]
		});
		if (!result.ok) throw new Error(result.kind);
		return result.match;
	};

	it('is held too when it keeps the date, with no vouch yet', () => {
		match.hold = { vouched: ['organizer'], otherVouched: false };
		const correction = correct(match.playedOn);
		expect(correction.hold).toEqual({ vouched: [], otherVouched: false });
		expect(match.hold).toBeUndefined();
		expect(holds(MANAGER_EMAIL)).toEqual([[correction.code, false]]);
	});

	it('is not held on another date', () => {
		expect(correct('2026-11-05').hold).toBeUndefined();
	});

	it('is not held when the match it replaces was not', () => {
		delete match.hold;
		expect(correct(match.playedOn).hold).toBeUndefined();
	});
});
