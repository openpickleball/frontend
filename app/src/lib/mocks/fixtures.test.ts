import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCode, parseMatchCode, parsePlayerCode } from '../domain/codes';
import { validateMatch } from '../domain/scores';
import {
	ACCOUNTS,
	CLUB_MATCH,
	COUNTED_EVENT_MATCH,
	EVENT_MATCH,
	GRANTED_CLUB,
	LARKSPUR,
	MANAGER_EMAIL,
	MATCHES,
	MINOR_PLAYER,
	PLAYERS,
	RATING_HISTORY,
	RATINGS,
	SENDING_APP,
	STATS,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from './fixtures';
import { createMockStore, type MockMatch } from './store';

/** Holds today's date still, so an age is the same on every run. */
function on(iso: string) {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(iso));
}

afterEach(() => {
	vi.useRealTimers();
});

describe('fixtures', () => {
	it('has a player who hides the gender division and one who hides both, with the age', () => {
		on('2026-12-12T18:00:00Z');
		const store = createMockStore();
		const bea = PLAYERS.find((p) => p.key === 'bea')!;
		const rosa = PLAYERS.find((p) => p.key === 'rosa')!;
		expect(store.publicProfile(bea.code, VERIFIED_EMAIL)).toMatchObject({
			gender_division: null,
			age: 31,
			age_group: null
		});
		expect(store.publicProfile(rosa.code, VERIFIED_EMAIL)).toMatchObject({
			gender_division: null,
			age: null,
			age_group: null
		});
		// The player always sees their own.
		expect(store.publicProfile(rosa.code, rosa.accountEmail!)).toMatchObject({
			gender_division: 'womens',
			age: 62,
			age_group: '50+'
		});
	});

	it('never sends an age under 18, to the player or anyone else, whatever the setting', () => {
		const store = createMockStore();
		const { code, accountEmail, birthYear } = MINOR_PLAYER;
		store.playerByCode(code)!.privacy.age_group_visibility = 'signed_in';
		for (const viewer of [accountEmail!, VERIFIED_EMAIL]) {
			// Born in January, so 17 until the 31st of the year they turn 18.
			on(`${birthYear + 18}-01-31T11:59:00Z`);
			expect(store.publicProfile(code, viewer)).toMatchObject({ age: null, age_group: null });
			on(`${birthYear + 18}-01-31T12:00:00Z`);
			expect(store.publicProfile(code, viewer)).toMatchObject({ age: 18, age_group: null });
		}
	});

	it('has about eight players with valid codes, one of them private', () => {
		expect(PLAYERS).toHaveLength(8);
		for (const player of PLAYERS) expect(parsePlayerCode(player.code).ok).toBe(true);
		expect(new Set(PLAYERS.map((p) => p.code)).size).toBe(8);
		expect(ACCOUNTS.filter((a) => !a.active)).toHaveLength(1);
	});

	it('has a player who keeps where they play to themselves, with ratings shown', () => {
		on('2026-12-12T18:00:00Z');
		const store = createMockStore();
		const idris = PLAYERS.find((p) => p.key === 'idris')!;
		expect(idris.privacy).toMatchObject({ city_region_visibility: 'private' });
		// Others see the name and code only, with no hint that anything is hidden.
		expect(store.publicProfile(idris.code, VERIFIED_EMAIL)).toEqual({
			code: idris.code,
			display_name: 'Idris Coldwell',
			city: null,
			region: null,
			home_club: null,
			gender_division: 'mens',
			// Born January 1990.
			age: 36,
			age_group: null,
			picture: null
		});
		// An adult's ratings are always shown to signed-in players. Idris has none yet.
		expect(store.ratingsFor(idris.code, VERIFIED_EMAIL)?.ratings).toEqual({});
		// The player always sees their own place.
		expect(store.publicProfile(idris.code, idris.accountEmail!)).toMatchObject({
			city: 'Plinthaven',
			region: 'Ostrevain'
		});
	});

	it('gives no fixture player a setting ADR 0097 retired', () => {
		for (const player of PLAYERS) {
			for (const key of [
				'match_history_visibility',
				'rating_history_visibility',
				'rating_visibility'
			]) {
				expect(player.privacy, player.key).not.toHaveProperty(key);
			}
		}
	});

	it('builds each display name from the first and last name, as adults in full', () => {
		for (const player of PLAYERS) {
			expect(player.privacy.name_format, player.key).toBe('full');
			expect(player.displayName, player.key).toBe(`${player.firstName} ${player.lastName}`);
		}
	});

	it('uses example.com addresses only', () => {
		for (const account of ACCOUNTS) expect(account.email).toMatch(/@example\.com$/);
		expect(ACCOUNTS.find((a) => a.email === 'player@example.com')?.verified).toBe(true);
		expect(ACCOUNTS.filter((a) => !a.verified).map((a) => a.email)).toEqual([
			'unverified@example.com'
		]);
	});

	it('has matches in every status, singles and doubles, and enough for two pages', () => {
		const store = createMockStore();
		const mine = store.state.matches.filter((m) =>
			m.teamA.concat(m.teamB).includes(PLAYERS[0].code)
		);
		expect(mine.length).toBeGreaterThan(20);
		for (const status of ['pending', 'confirmed', 'disputed', 'voided']) {
			expect(MATCHES.some((m) => m.status === status)).toBe(true);
		}
		expect(MATCHES.some((m) => m.format === 'singles')).toBe(true);
		expect(MATCHES.some((m) => m.format === 'doubles')).toBe(true);
	});

	it('shows the viewer fields for a participant and a stranger', () => {
		const store = createMockStore();
		const accountOf = (key: string) => PLAYERS.find((p) => p.key === key)?.accountEmail ?? null;
		const waiting = store.state.matches.find((m) => m.seq === MATCHES.length);
		if (!waiting) throw new Error('fixture match is missing');
		// Tamsin plays on side A. Bea, on side B, has confirmed.
		expect(store.matchOut(waiting, VERIFIED_EMAIL)).toMatchObject({
			my_team: 'A',
			my_decision: 'none',
			confirmed_by_team: { a: false, b: true },
			created_at: '2026-11-14T18:00:00Z'
		});
		const outsider = store.matchOut(waiting, accountOf('rosa'));
		expect(outsider).toMatchObject({ my_team: null, my_decision: 'none', confirmed_by_team: null });
		// Disputing straight away records the dispute and no confirmation.
		store.changeMatch(VERIFIED_EMAIL, waiting.code, 'dispute');
		expect(store.matchOut(waiting, VERIFIED_EMAIL)).toMatchObject({
			my_decision: 'dispute',
			confirmed_by_team: { a: false, b: true }
		});
		expect(store.matchOut(waiting, null).my_team).toBeNull();
	});

	it('sends the Event and Club of the Event match, and the Club of the Club-only match', () => {
		const store = createMockStore();
		const eventMatch = store.matchByCode(buildCode('match', EVENT_MATCH));
		const clubMatch = store.matchByCode(buildCode('match', CLUB_MATCH));
		if (!eventMatch || !clubMatch) throw new Error('fixture match is missing');
		expect(store.matchOut(eventMatch, VERIFIED_EMAIL)).toMatchObject({
			event: { code: 'E-SEED-0001', name: 'Larkspur Winter League', organizer: LARKSPUR },
			club: { code: GRANTED_CLUB, name: 'Juniper Court Club' }
		});
		expect(store.matchOut(clubMatch, VERIFIED_EMAIL)).toMatchObject({
			event: null,
			club: { code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club' }
		});
	});

	it('has the signed-in player in both, pending or disputed, and sends no organizer name', () => {
		const store = createMockStore();
		const own = PLAYERS[0].code;
		for (const random of [EVENT_MATCH, CLUB_MATCH]) {
			const match = store.matchByCode(buildCode('match', random));
			if (!match) throw new Error('fixture match is missing');
			expect([...match.teamA, ...match.teamB]).toContain(own);
			expect(['pending', 'disputed']).toContain(match.status);
			const out = JSON.stringify(store.matchOut(match, VERIFIED_EMAIL));
			expect(out).not.toContain('Larkspur Paddle League');
		}
	});

	it('sends every other match with no event and no club', () => {
		const store = createMockStore();
		const named = [EVENT_MATCH, CLUB_MATCH, COUNTED_EVENT_MATCH].map((random) =>
			buildCode('match', random)
		);
		const others = store.state.matches.filter((m) => !named.includes(m.code));
		expect(others).toHaveLength(store.state.matches.length - 3);
		for (const match of others) {
			const out = store.matchOut(match, VERIFIED_EMAIL);
			expect(out).toHaveProperty('event', null);
			expect(out).toHaveProperty('club', null);
		}
	});

	// list_my_holds and vouch_for_match: a player is given, and may vouch for, only a held match
	// with no Event. A Club-only match has no level, so nobody vouches for it, and an Event match
	// is for the organizer's members. Either one is a 404 to a player, as for an unknown code.
	it('keeps held Event and Club-only matches from a player, in the list and the vouch', () => {
		const store = createMockStore();
		const held = [EVENT_MATCH, CLUB_MATCH].map((random) => {
			const match = store.matchByCode(buildCode('match', random));
			if (!match) throw new Error('fixture match is missing');
			match.hold = { vouched: [], otherVouched: true };
			return match;
		});
		const listed = store.listMyHolds(VERIFIED_EMAIL, 50, 0).items.map((h) => h.match.code);
		expect(listed.length).toBeGreaterThan(0);
		for (const match of held) {
			expect(listed).not.toContain(match.code);
			expect(store.vouch(VERIFIED_EMAIL, match.code)).toEqual({ ok: false, kind: 'not_found' });
			expect(match.hold).toEqual({ vouched: [], otherVouched: true });
		}
	});

	// The backend lets a participant dispute a match that is already confirmed (workflow.dispute_match).
	it('reports a dispute after a confirm without taking the confirmation back', () => {
		const store = createMockStore();
		const waiting = store.state.matches.find((m) => m.seq === MATCHES.length);
		if (!waiting) throw new Error('fixture match is missing');
		expect(store.changeMatch(VERIFIED_EMAIL, waiting.code, 'confirm').ok).toBe(true);
		expect(store.matchOut(waiting, VERIFIED_EMAIL)).toMatchObject({
			my_decision: 'confirm',
			confirmed_by_team: { a: true, b: true },
			status: 'confirmed'
		});
		expect(store.changeMatch(VERIFIED_EMAIL, waiting.code, 'dispute').ok).toBe(true);
		// A dispute is not a confirmation: Tamsin's side still counts as confirmed.
		expect(store.matchOut(waiting, VERIFIED_EMAIL)).toMatchObject({
			my_decision: 'dispute',
			confirmed_by_team: { a: true, b: true },
			status: 'disputed'
		});
	});

	it('reports a withdrawn dispute as withdraw, and disputing again changes nothing', () => {
		const store = createMockStore();
		const disputed = store.matchByCode(buildCode('match', 'R5GK9WBD2XF'));
		if (!disputed) throw new Error('fixture match is missing');
		// Tamsin withdrew her dispute. Bea's dispute keeps the match disputed.
		expect(store.matchOut(disputed, VERIFIED_EMAIL)).toMatchObject({
			status: 'disputed',
			my_decision: 'withdraw'
		});
		const before = disputed.decisions.length;
		expect(store.changeMatch(VERIFIED_EMAIL, disputed.code, 'dispute').ok).toBe(true);
		expect(disputed.decisions).toHaveLength(before);
		expect(store.matchOut(disputed, VERIFIED_EMAIL).my_decision).toBe('withdraw');
	});

	it('sends the app that sent a match with no Event, whose players cannot correct it', () => {
		const store = createMockStore();
		const sent = store.state.matches.filter((m) => m.sentByApp);
		expect(sent).toHaveLength(1);
		const [match] = sent;
		expect(match.event).toBeUndefined();
		expect(match.submittedBy).toBeNull();
		expect(store.matchOut(match, VERIFIED_EMAIL).sent_by_app).toEqual({ name: SENDING_APP });
		const others = store.state.matches.filter((m) => m !== match);
		for (const other of others) {
			expect(store.matchOut(other, VERIFIED_EMAIL).sent_by_app).toBeNull();
		}

		match.status = 'pending';
		const body = {
			format: match.format,
			played_on: match.playedOn,
			team_a: match.teamA,
			team_b: match.teamB,
			games: match.games.map((g) => ({ team_a: g.a, team_b: g.b }))
		} as Parameters<typeof store.correctMatch>[2];
		const refused = { ok: false, kind: 'not_found' };
		expect(store.correctMatch(VERIFIED_EMAIL, match.code, body)).toEqual(refused);
		delete match.sentByApp;
		expect(store.correctMatch(VERIFIED_EMAIL, match.code, body)).not.toEqual(refused);
	});

	it('says whether the player can dispute, or withdraw an open dispute', () => {
		const store = createMockStore();
		const answers = (match: MockMatch, email: string | null) => {
			const { can_dispute, can_withdraw_dispute } = store.matchOut(match, email);
			return { can_dispute, can_withdraw_dispute };
		};
		const neither = { can_dispute: false, can_withdraw_dispute: false };
		const disputable = { can_dispute: true, can_withdraw_dispute: false };
		const open = { can_dispute: false, can_withdraw_dispute: true };
		const email = (key: string) => PLAYERS.find((p) => p.key === key)!.accountEmail!;
		const find = (random: string) => store.matchByCode(buildCode('match', random))!;

		// Pending and confirmed, and someone who did not play or is not known.
		const pending = find('7QK2H9WD3NF');
		expect(answers(pending, VERIFIED_EMAIL)).toEqual(disputable);
		expect(answers(pending, email('rosa'))).toEqual(neither);
		expect(answers(pending, null)).toEqual(neither);
		expect(answers(find('D9PW5KXE7RM'), VERIFIED_EMAIL)).toEqual(disputable);
		expect(answers(find('B8TS4PCX1JW'), VERIFIED_EMAIL)).toEqual(neither);

		// Tamsin withdrew, Bea's dispute is open, and Kit has not disputed.
		const shared = find('R5GK9WBD2XF');
		expect(answers(shared, VERIFIED_EMAIL)).toEqual(neither);
		expect(answers(shared, email('bea'))).toEqual(open);
		expect(answers(shared, email('kit'))).toEqual(disputable);
	});

	it('offers neither answer after a dispute, a withdrawal and a confirmation', () => {
		for (const random of ['7QK2H9WD3NF', 'D9PW5KXE7RM']) {
			const store = createMockStore();
			const match = store.matchByCode(buildCode('match', random))!;
			store.changeMatch(VERIFIED_EMAIL, match.code, 'dispute');
			expect(store.matchOut(match, VERIFIED_EMAIL)).toMatchObject({
				can_dispute: false,
				can_withdraw_dispute: true
			});
			store.withdrawDispute(VERIFIED_EMAIL, match.code);
			store.changeMatch(VERIFIED_EMAIL, match.code, 'confirm');
			expect(store.matchOut(match, VERIFIED_EMAIL)).toMatchObject({
				status: 'confirmed',
				can_dispute: false,
				can_withdraw_dispute: false
			});
		}
	});

	it('counts a dispute the organizer settled as closed once another player disputes', () => {
		const store = createMockStore();
		const nell = PLAYERS.find((p) => p.key === 'nell')!.accountEmail!;
		const match = store.matchByCode(buildCode('match', EVENT_MATCH))!;
		expect(store.matchOut(match, nell).can_withdraw_dispute).toBe(true);

		expect(store.resolveDispute(MANAGER_EMAIL, match.code, 'confirmed').ok).toBe(true);
		store.changeMatch(VERIFIED_EMAIL, match.code, 'dispute');

		expect(store.matchOut(match, nell)).toMatchObject({
			status: 'disputed',
			my_decision: 'dispute',
			can_dispute: false,
			can_withdraw_dispute: false
		});
		expect(store.withdrawDispute(nell, match.code)).toEqual({ ok: false, kind: 'conflict' });
		// Tamsin's is the only open one, so her withdrawal ends the dispute.
		expect(store.matchOut(match, VERIFIED_EMAIL).can_withdraw_dispute).toBe(true);
		expect(store.withdrawDispute(VERIFIED_EMAIL, match.code).ok).toBe(true);
		expect(match.status).toBe('confirmed');
	});

	it('withdraws as workflow.withdraw_dispute does', () => {
		const store = createMockStore();
		const own = store.state.matches.find(
			(m) =>
				m.status === 'disputed' &&
				m.decisions.every((d) => d.player === PLAYERS[0].code && d.decision === 'dispute')
		);
		const shared = store.matchByCode(buildCode('match', 'R5GK9WBD2XF'));
		const confirmed = store.matchByCode(buildCode('match', 'D9PW5KXE7RM'));
		const notHers = store.matchByCode(buildCode('match', 'C4VD8RME2TX'));
		if (!own || !shared || !confirmed || !notHers) throw new Error('fixture match is missing');

		// Not in the match: the unknown-code 404.
		expect(store.withdrawDispute(VERIFIED_EMAIL, notHers.code)).toEqual({
			ok: false,
			kind: 'not_found'
		});
		// No open dispute of hers: 409.
		expect(store.withdrawDispute(VERIFIED_EMAIL, confirmed.code)).toEqual({
			ok: false,
			kind: 'conflict'
		});
		// Already withdrawn: a repeat changes nothing, and Bea's dispute keeps it disputed.
		expect(store.withdrawDispute(VERIFIED_EMAIL, shared.code).ok).toBe(true);
		expect(shared.status).toBe('disputed');

		// Her own dispute, the only one open: the match goes back to pending.
		expect(store.withdrawDispute(VERIFIED_EMAIL, own.code).ok).toBe(true);
		expect(store.matchOut(own, VERIFIED_EMAIL)).toMatchObject({
			status: 'pending',
			my_decision: 'withdraw'
		});

		// A confirmed match she disputes goes back to confirmed once Oren's dispute is withdrawn too.
		const both = store.state.matches.find(
			(m) => m.status === 'confirmed' && m.teamA.includes(PLAYERS[0].code) && m.teamB.length === 1
		)!;
		const opponent = PLAYERS.find((p) => p.code === both.teamB[0])!.accountEmail!;
		store.changeMatch(VERIFIED_EMAIL, both.code, 'dispute');
		store.changeMatch(opponent, both.code, 'dispute');
		store.withdrawDispute(VERIFIED_EMAIL, both.code);
		expect(both.status).toBe('disputed');
		store.withdrawDispute(opponent, both.code);
		expect(both.status).toBe('confirmed');

		// A voided match is a 409, even after a withdraw.
		own.status = 'voided';
		expect(store.withdrawDispute(VERIFIED_EMAIL, own.code)).toEqual({
			ok: false,
			kind: 'conflict'
		});
	});

	it('lists holds and vouches as workflow.vouch_for_match does', () => {
		const store = createMockStore();
		const held = store.matchByCode(buildCode('match', 'H2ZA6TQN4CJ'))!;
		const vouched = store.matchByCode(buildCode('match', '6YEM3HNV8QT'))!;
		const notHers = store.matchByCode(buildCode('match', 'C4VD8RME2TX'))!;
		const confirmed = store.matchByCode(buildCode('match', 'D9PW5KXE7RM'))!;
		const rosa = PLAYERS.find((p) => p.key === 'rosa')!.accountEmail!;
		const holds = (email: string) =>
			store.listMyHolds(email, 20, 0).items.map((h) => [h.match.code, h.vouched]);

		// Newest first, with her own side's vouch. Rosa's team vouched for the first one.
		expect(holds(VERIFIED_EMAIL)).toEqual([
			[held.code, false],
			[vouched.code, true]
		]);
		expect(holds(rosa)).toEqual([[held.code, true]]);
		expect(store.listMyHolds('nobody@example.com', 20, 0)).toEqual({ items: [], count: 0 });

		expect(store.vouch(VERIFIED_EMAIL, notHers.code)).toEqual({ ok: false, kind: 'not_found' });
		expect(store.vouch(VERIFIED_EMAIL, confirmed.code)).toEqual({ ok: false, kind: 'conflict' });

		// Her team still owes the other match's vouch, so the hold stays after a repeat.
		expect(store.vouch(VERIFIED_EMAIL, vouched.code).ok).toBe(true);
		expect(vouched.hold).toEqual({ vouched: ['A'], otherVouched: false });

		// Both teams and the other match have vouched: the hold ends and the match leaves the list.
		expect(store.vouch(VERIFIED_EMAIL, held.code).ok).toBe(true);
		expect(held.hold).toBeUndefined();
		expect(holds(VERIFIED_EMAIL)).toEqual([[vouched.code, true]]);
		expect(store.vouch(VERIFIED_EMAIL, held.code)).toEqual({ ok: false, kind: 'conflict' });

		// A voided match is not listed, and a vouch on it is a 409.
		vouched.status = 'voided';
		expect(holds(VERIFIED_EMAIL)).toEqual([]);
		expect(store.vouch(VERIFIED_EMAIL, vouched.code)).toEqual({ ok: false, kind: 'conflict' });
	});

	it("lists a pending match as awaiting until the player's team confirms or disputes", () => {
		const store = createMockStore();
		const codes = () =>
			store.listAwaitingConfirmation(VERIFIED_EMAIL, 20, 0).items.map((m) => m.code);
		const waiting = store.state.matches.find((m) => m.seq === MATCHES.length);
		if (!waiting) throw new Error('fixture match is missing');
		expect(codes()).toContain(waiting.code);
		store.changeMatch(VERIFIED_EMAIL, waiting.code, 'confirm');
		expect(codes()).not.toContain(waiting.code);
		expect(store.listAwaitingConfirmation('nobody@example.com', 20, 0)).toEqual({
			items: [],
			count: 0
		});
	});

	it('has valid, unique match codes', () => {
		const store = createMockStore();
		const codes = store.state.matches.map((m) => m.code);
		for (const code of codes) expect(parseMatchCode(code).ok).toBe(true);
		expect(new Set(codes).size).toBe(codes.length);
	});

	it('has scores that pass the same rules the backend applies', () => {
		const store = createMockStore();
		const now = new Date('2026-11-17T12:00:00Z');
		for (const match of store.state.matches) {
			const result = validateMatch(
				{
					format: match.format,
					playedOn: match.playedOn,
					teamA: match.teamA,
					teamB: match.teamB,
					games: match.games.map((g) => ({ teamA: g.a, teamB: g.b })),
					gameTarget: match.gameTarget,
					scoringType: match.scoringType
				},
				now
			);
			expect(result.ok, match.code).toBe(true);
			if (result.ok) expect(result.value.bestOf, match.code).toBe(match.bestOf);
		}
	});

	it('labels ratings as demonstration ratings, with reliability 0 to 100', () => {
		for (const byFormat of Object.values(RATINGS)) {
			for (const rating of Object.values(byFormat ?? {})) {
				expect(rating.demonstration).toBe(true);
				expect(rating.reliability).toBeGreaterThan(1);
				expect(rating.reliability).toBeLessThanOrEqual(100);
			}
		}
	});

	it('lists rating history newest first, ending at the current ratings', () => {
		for (const [key, changes] of Object.entries(RATING_HISTORY)) {
			const times = (changes ?? []).map((item) => item.recorded_at);
			expect([...times].sort().reverse(), key).toEqual(times);
			for (const item of changes ?? []) {
				expect(item.demonstration).toBe(true);
				expect(item.reliability).toBeLessThanOrEqual(100);
				// The newest change in a format that still has a rating is that rating.
				const current = RATINGS[key as keyof typeof RATINGS]?.[item.rating_format];
				const newest = changes?.find((other) => other.rating_format === item.rating_format);
				if (current && newest === item) expect(item.rating, key).toBe(current.rating);
				if (!current && newest === item) expect(item.kind, key).toBe('removed');
			}
		}
	});

	it('writes a recount row for every rated format, and labels provisional by the newest change', () => {
		// The backend's recount replays the whole ledger: it writes a row for each format the player
		// is rated in (`_apply_replay`, apps/ratings/services.py), and a rating whose newest change
		// is a recount is not provisional, while one whose newest change is a live update is.
		const recount = (kind: string) => kind === 'replay' || kind === 'removed';
		const keys = new Set([...Object.keys(RATING_HISTORY), ...Object.keys(RATINGS)]);
		for (const key of keys) {
			const changes = RATING_HISTORY[key as keyof typeof RATING_HISTORY] ?? [];
			const ratings = RATINGS[key as keyof typeof RATINGS] ?? {};
			const moments = new Set(changes.filter((c) => recount(c.kind)).map((c) => c.recorded_at));
			for (const moment of moments) {
				// Rated just before the recount: the newest earlier change is not a removal.
				const before = new Set<string>();
				for (const format of new Set(changes.map((c) => c.rating_format))) {
					const earlier = changes.find((c) => c.rating_format === format && c.recorded_at < moment);
					if (earlier && earlier.kind !== 'removed') before.add(format);
				}
				// Rated now with nothing in the history before: its rating counts as of the recount.
				for (const [format, rating] of Object.entries(ratings)) {
					if (rating && rating.updated_at <= moment) before.add(format);
				}
				const written = changes
					.filter((c) => c.recorded_at === moment && recount(c.kind))
					.map((c) => c.rating_format);
				for (const format of before) expect(written, `${key} ${moment}`).toContain(format);
			}
			for (const [format, rating] of Object.entries(ratings)) {
				const newest = changes.find((c) => c.rating_format === format);
				expect(newest, `${key} ${format}`).toBeDefined();
				expect(newest!.recorded_at, `${key} ${format}`).toBe(rating!.updated_at);
				expect(rating!.provisional, `${key} ${format}`).toBe(newest!.kind === 'live_update');
			}
			for (const change of changes) {
				if (change.kind !== 'live_update') expect(change.provisional, key).toBe(false);
			}
		}
	});

	it('names the match and its change on every live update, and on nothing else', () => {
		for (const [key, changes] of Object.entries(RATING_HISTORY)) {
			for (const item of changes ?? []) {
				if (item.kind === 'live_update') {
					expect(item.match && parseMatchCode(item.match).ok, key).toBe(true);
					expect(typeof item.delta, key).toBe('number');
				} else {
					expect(item.match, key).toBeNull();
					expect(item.delta, key).toBeNull();
				}
			}
		}
	});

	it('links each live update to a confirmed, unheld match it counts in, played by then', () => {
		const division = (key: string) => PLAYERS.find((p) => p.key === key)!.genderDivision;
		// The rating format a match counts in, from the players' divisions.
		const formatOf = (m: (typeof MATCHES)[number]) => {
			if (m.format === 'singles') return 'singles';
			const all = [...m.teamA, ...m.teamB].map(division);
			if (all.every((d) => d === 'womens')) return 'doubles_women';
			if (all.every((d) => d === 'mens')) return 'doubles_men';
			const mixed = (team: readonly string[]) => new Set(team.map(division)).size === 2;
			return mixed(m.teamA) && mixed(m.teamB) ? 'mixed_doubles' : 'doubles';
		};
		let linked = 0;
		for (const [key, changes] of Object.entries(RATING_HISTORY)) {
			for (const item of changes ?? []) {
				if (item.match === null) continue;
				linked++;
				const match = MATCHES.find((m) => buildCode('match', m.random) === item.match);
				expect(match, item.match).toBeDefined();
				expect([...match!.teamA, ...match!.teamB]).toContain(key);
				expect(match!.status, item.match).toBe('confirmed');
				expect(match!.hold, item.match).toBeUndefined();
				// A category doubles match (mixed, men's or women's) also updates overall Doubles: the
				// backend's `LiveUpdate.summaries` (apps/ratings/engine_adapter.py) holds "the Match's
				// own format, plus overall doubles for a category doubles match whose parent update
				// counted". So a Doubles update may name a doubles match of any rating format, and a
				// category update must name a match of that format.
				const matchFormat = formatOf(match!);
				if (item.rating_format === 'doubles') expect(matchFormat, item.match).not.toBe('singles');
				else expect(matchFormat, item.match).toBe(item.rating_format);
				expect(match!.playedOn <= item.recorded_at.slice(0, 10), item.match).toBe(true);
			}
		}
		expect(linked).toBeGreaterThan(0);
	});

	it('keeps the stats true to themselves: ties count as played, means only for doubles', () => {
		let tied = 0;
		let nullMean = 0;
		for (const [key, byFormat] of Object.entries(STATS)) {
			for (const [format, entry] of Object.entries(byFormat ?? {})) {
				expect(entry.demonstration, key).toBe(true);
				expect(entry.wins + entry.losses, key).toBeLessThanOrEqual(entry.matches_played);
				if (entry.wins + entry.losses < entry.matches_played) tied++;
				if (format === 'singles') {
					expect(entry.average_partner_rating, key).toBeNull();
					expect(entry.average_opponent_rating, key).toBeNull();
				} else if (entry.average_partner_rating === null) {
					nullMean++;
				}
				// A mean and its reliability are null together.
				expect(entry.average_partner_reliability === null, key).toBe(
					entry.average_partner_rating === null
				);
				expect(entry.average_opponent_reliability === null, key).toBe(
					entry.average_opponent_rating === null
				);
			}
		}
		expect(tied).toBeGreaterThan(0);
		expect(nullMean).toBeGreaterThan(0);
	});
});

describe('the mock store snapshot', () => {
	it('restores its own snapshot', () => {
		const store = createMockStore();
		expect(store.restore(store.snapshot())).toBe(true);
	});

	it('drops a snapshot whose players have the old shape (home club, no city)', () => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as { players: Record<string, unknown>[] };
		old.players = old.players.map(({ code, displayName, accountEmail, privacy }) => ({
			code,
			displayName,
			accountEmail,
			homeClub: null,
			privacy
		}));
		expect(store.restore(JSON.stringify(old))).toBe(false);
		expect(store.state.players[0]).toHaveProperty('city');
	});

	it('drops a snapshot whose players have no first and last name or name format', () => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as { players: Record<string, unknown>[] };
		old.players = old.players.map((saved) => {
			const rest = { ...saved };
			delete rest.firstName;
			delete rest.lastName;
			const privacy = { ...(rest.privacy as Record<string, unknown>) };
			delete privacy.name_format;
			return { ...rest, privacy };
		});
		expect(store.restore(JSON.stringify(old))).toBe(false);
		expect(store.state.players[0].privacy.name_format).toBe('full');
	});

	it('drops a snapshot whose players have no picture setting (before backend 46164794)', () => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as { players: Record<string, unknown>[] };
		old.players = old.players.map((saved) => {
			const privacy = { ...(saved.privacy as Record<string, unknown>) };
			delete privacy.picture_visibility;
			return { ...saved, privacy };
		});
		expect(store.restore(JSON.stringify(old))).toBe(false);
		expect(store.state.players[0].privacy.picture_visibility).toBe('signed_in');
	});

	it('drops a snapshot whose ratings have the old mocked shape', () => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as { ratings: Record<string, unknown> };
		old.ratings = { [PLAYERS[0].code]: { ratings: {}, demonstration: true } };
		expect(store.restore(JSON.stringify(old))).toBe(false);
	});

	it('restores a snapshot from before the signup hold', () => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as Record<string, unknown>;
		delete old.signupHold;
		expect(store.restore(JSON.stringify(old))).toBe(true);
		expect(store.state.signupHold ?? null).toBeNull();
	});

	it('restores a snapshot with a hold in this shape', () => {
		const store = createMockStore();
		store.holdSignup('hold@example.com', {
			birthYear: 1990,
			birthMonth: 6,
			genderDivision: 'womens',
			firstName: 'Fern',
			lastName: 'Mock',
			city: '',
			region: ''
		});
		const saved = store.snapshot();
		const other = createMockStore();
		expect(other.restore(saved)).toBe(true);
		expect(other.state.signupHold?.email).toBe('hold@example.com');
	});

	it.each([
		['a string', 'held'],
		['a hold with no names', { email: null, birthYear: 1990, birthMonth: 6 }],
		[
			'a hold with a numeric email',
			{
				email: 7,
				birthYear: 1990,
				birthMonth: 6,
				genderDivision: 'mens',
				firstName: 'Sam',
				lastName: 'Rivera',
				city: '',
				region: ''
			}
		]
	])('drops a snapshot whose hold is %s', (_, hold) => {
		const store = createMockStore();
		const old = JSON.parse(store.snapshot()) as Record<string, unknown>;
		old.signupHold = hold;
		expect(store.restore(JSON.stringify(old))).toBe(false);
	});
});
