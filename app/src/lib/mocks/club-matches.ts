import type { components } from '../api/generated/open';
import { clubAllows, clubVisibility, readableClub } from './clubs';
import { shownAge } from './player-rules';
import type { MockMatch, MockStore } from './store';

type Schemas = components['schemas'];
type ClubMatchOut = Schemas['ClubMatchOut'];

/** The most matches of a club in one answer, and how many come when the app names no number. */
export const CLUB_MATCHES_PAGE = 5;

/**
 * Whether the match was played at the club: it names the club, or it names none and its Event is at
 * the club, whose list of Events has only those of organizers that the club allows.
 */
function playedAt(store: MockStore, match: MockMatch, club: string): boolean {
	if (match.club) return match.club.code === club;
	const event = store.state.events.find(({ code }) => code === match.event?.code);
	return event?.club === club && clubAllows(store, club, event.organizer);
}

/** Every player shows their clubs, is active and is 18 or older. Player search has no part in it. */
function everyPlayerShows(store: MockStore, { teamA, teamB }: MockMatch): boolean {
	return [...teamA, ...teamB].every((code) => {
		const player = store.playerByCode(code);
		if (!player || !store.isActivePlayer(code)) return false;
		const { birthYear, birthMonth } = player;
		if (birthYear === null || birthMonth === null) return false;
		return shownAge(birthYear, birthMonth) !== null && clubVisibility(player) === 'signed_in';
	});
}

const newest = (a: MockMatch, b: MockMatch): number =>
	b.playedOn.localeCompare(a.playedOn) || b.createdAt.localeCompare(a.createdAt) || b.seq - a.seq;

/** A match with nothing about its status, its organizer or the viewer. */
function clubMatchOut(store: MockStore, match: MockMatch): ClubMatchOut {
	const out = store.matchOut(match, null);
	return {
		code: out.code,
		format: out.format,
		played_on: out.played_on,
		best_of: out.best_of,
		scoring_type: out.scoring_type,
		game_target: out.game_target,
		win_by: out.win_by,
		score_cap: out.score_cap,
		team_a: out.team_a,
		team_b: out.team_b,
		games: out.games,
		event_name: out.event?.name ?? null
	};
}

/**
 * `list_club_matches` (backend ADRs 0176 and 0177): the confirmed matches played at the club, the
 * same for every viewer. Null for the 404 of `get_club`.
 */
export function clubMatches(
	store: MockStore,
	email: string,
	code: string,
	{ limit, offset }: { limit: number; offset: number }
): Schemas['PagedClubMatchOut'] | null {
	const club = readableClub(store, email, code);
	if (!club) return null;
	const listed = store.state.matches
		.filter((match) => match.status === 'confirmed' && !match.hold)
		.filter((match) => playedAt(store, match, club.code) && everyPlayerShows(store, match))
		.sort(newest);
	return {
		items: listed.slice(offset, offset + limit).map((match) => clubMatchOut(store, match)),
		count: listed.length
	};
}
