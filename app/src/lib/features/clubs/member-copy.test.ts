/** The words about joining a club and its members (frontend#993). Made-up names only. */
import { describe, expect, it } from 'vitest';
import type { MySettings, Visibility } from '#lib/features/players/index.js';
import * as copy from './copy.js';

const CLUB = 'Osier Lane Club';
const settings = (
	club: Visibility,
	search: Visibility,
	ranking: Visibility = 'signed_in',
	nameLocked = false
) => ({ nameLocked, privacy: { club, search, ranking } }) as MySettings;
const RANKED = settings('signed_in', 'signed_in');
const LISTED = settings('signed_in', 'signed_in', 'private');
const HIDDEN = settings('private', 'signed_in');
const NOT_IN_SEARCH = settings('signed_in', 'private');
const TEEN = settings('private', 'private', 'private', true);
const MATCHES =
	"Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not.";

describe('Join', () => {
	it.each([
		[
			'shows their clubs and appears in rankings',
			RANKED,
			"Every signed-in player can see your name in the club's list of members. If you're in OPEN's rankings, they can also see you in the club's rankings, with your rating.",
			MATCHES
		],
		[
			'shows their clubs and left rankings',
			LISTED,
			"Every signed-in player can see your name in the club's list of members.",
			MATCHES
		],
		[
			'hides their clubs',
			HIDDEN,
			"Your clubs are hidden, so you won't be in the club's list of members or its matches."
		],
		[
			'is not in search',
			NOT_IN_SEARCH,
			"You're not in player search, so you won't be in the club's list of members.",
			MATCHES
		],
		[
			'is aged 13 to 17',
			TEEN,
			"You won't be in the club's list of members or its matches. You can show your clubs from age 18."
		],
		[
			'has settings we could not read',
			null,
			"Your settings for clubs, player search and rankings decide whether other players see you in the club's list of members, its rankings and its matches."
		]
	] as const)('says who will see a player who %s', (_, own, ...lines) => {
		expect(copy.joinText(CLUB, own)).toEqual({
			title: 'Join Osier Lane Club?',
			means: [...lines, 'Nobody at the club approves new members.']
		});
	});
});

it('says what leaving does to the home club, as far as the app knows', () => {
	const means = (isHome: boolean | null) => copy.leaveClubText(CLUB, isHome).means;
	expect(means(false)).toEqual(['You can join again at any time.']);
	expect(means(true)).toEqual([
		"It's your home club, so you'll have no home club.",
		'You can join again at any time.'
	]);
	expect(means(null)).toEqual([
		"If it's your home club, you'll have no home club.",
		'You can join again at any time.'
	]);
});

it('offers no way back into a club that OPEN took down', () => {
	expect(copy.leaveClubText(CLUB, null, true).means).toEqual([
		"If it's your home club, you'll have no home club."
	]);
});

it('has other words for an admin who gives up that role, who can still be a member', () => {
	expect(copy.leaveText(CLUB).title).toBe('Stop being an admin of Osier Lane Club?');
	expect(copy.youLeft(CLUB)).toBe('You left Osier Lane Club.');
	expect(copy.leaveNotAllowed(CLUB)).not.toMatch(/leave/i);
	expect(copy.youLeftAdmins(CLUB)).toBe("You're no longer an admin of Osier Lane Club.");
});

it('tells a member who is not listed why, and nobody else anything', () => {
	expect(copy.unlistedNote(HIDDEN)).toBe(
		"You're a member. Your clubs are hidden, so you're not in the club's list of members."
	);
	expect(copy.unlistedNote(TEEN)).toBe(
		"You're a member. Your clubs are hidden, so you're not in the club's list of members."
	);
	expect(copy.unlistedNote(NOT_IN_SEARCH)).toBe(
		"You're a member. You're not in player search, so you're not in the club's list of members."
	);
	expect(copy.unlistedNote(LISTED)).toBeNull();
	expect(copy.unlistedNote(RANKED)).toBeNull();
	expect(copy.unlistedNote(null)).toBeNull();
});

it('counts members and names', () => {
	// No "0 members": a member who isn't listed would read that beside "You're a member."
	expect([0, 1, 12].map(copy.memberCountText)).toEqual(['', '1 member', '12 members']);
	expect([0, 1, 12].map(copy.matchCountText)).toEqual([
		'No name in this list matches.',
		'1 name matches.',
		'12 names match.'
	]);
});

it('names the rankings by their format, and says when to try them again', () => {
	expect(copy.rankingsLabel('doubles')).toBe('Doubles rankings');
	expect(copy.rankingsLabel('singles')).toBe('Singles rankings');
	expect(copy.rankingsEmpty('doubles')).toBe('No Doubles rankings to show for this club.');
	expect(copy.rankingsEmpty('singles')).toBe('No Singles rankings to show for this club.');
	expect(copy.rankingsLoadFailed({ kind: 'throttled', retryAfter: 7200 })).toBe(
		'Too many requests. Try again in 2 hours.'
	);
});

it('says nothing of matches to a player under 18 with their clubs shown, as from an older setting', () => {
	const own = settings('signed_in', 'signed_in', 'private', true);
	expect(copy.joinText(CLUB, own).means.join(' ')).not.toMatch(/match/i);
	expect(copy.isInMatches(own)).toBe(false);
});

it('says which matches are listed, and when to try them again', () => {
	expect(copy.MATCHES_RULE).toBe(
		'Only confirmed matches where every player shows their clubs are listed here.'
	);
	expect(copy.MATCHES_EMPTY).toBe('No matches to show for this club.');
	expect(copy.matchesLoadFailed({ kind: 'throttled', retryAfter: 7200 })).toBe(
		'Too many requests. Try again in 2 hours.'
	);
});

it("never says that a match was left out of a club's list, or why it is short or empty", () => {
	const texts = [
		...[RANKED, LISTED, HIDDEN, NOT_IN_SEARCH, TEEN, null].flatMap(
			(own) => copy.joinText(CLUB, own).means
		),
		// `MATCHES_RULE` is the one exception (Decision 7a), and says the rule only.
		copy.MATCHES_TITLE,
		copy.MATCHES_LABEL,
		copy.MATCHES_LOADING,
		copy.MATCHES_EMPTY,
		copy.MORE_MATCHES_FAILED,
		copy.matchesLoadFailed({ kind: 'server' })
	];
	for (const text of texts) {
		expect(text).not.toMatch(
			/left out|missing|not listed|some matches|other matches|nobody (has )?play|no matches (were|have been)|yet\b/i
		);
	}
	expect(copy.MATCHES_EMPTY).not.toMatch(/setting|hid|show their|because|player/i);
});

it('never says that somebody is missing from the rankings, or that a rating there is official', () => {
	const texts = [
		...copy.joinText(CLUB, RANKED).means,
		...copy.joinText(CLUB, null).means,
		copy.RANKINGS_TITLE,
		copy.RANKINGS_LOADING,
		copy.rankingsLabel('doubles'),
		copy.rankingsEmpty('doubles'),
		copy.rankingsEmpty('singles'),
		copy.rankingsLoadFailed({ kind: 'server' }),
		copy.MORE_RANKED_FAILED,
		copy.RANKINGS_DEPTH_NOTE
	];
	for (const text of texts) {
		expect(text).not.toMatch(
			/hidden|missing|left out|some members|no rated|unrated|official|OPEN rating|verified/i
		);
	}
});

it('never says that the club checked its members, that some are missing, or that they may act for it', () => {
	const texts = [
		...[RANKED, LISTED, HIDDEN, NOT_IN_SEARCH, TEEN, null].flatMap((own) => [
			...copy.joinText(CLUB, own).means,
			copy.unlistedNote(own) ?? ''
		]),
		...[true, false, null].flatMap((home) => copy.leaveClubText(CLUB, home).means),
		...Object.values(copy.replaceHomeText(CLUB, 'Alder Court')).flat(),
		copy.memberCountText(12),
		copy.matchCountText(0),
		copy.matchCountText(12),
		copy.youJoined(CLUB),
		copy.youLeft(CLUB),
		copy.notMember(CLUB),
		copy.homeClubSet(CLUB),
		copy.HOME_CLUB_REMOVED,
		copy.MEMBERS_TITLE,
		copy.MEMBERS_EMPTY,
		copy.MEMBERS_SEARCH_LABEL,
		copy.CLUB_LIMIT_TEXT,
		copy.UNSURE,
		copy.NOT_THROUGH,
		copy.JOIN_NEEDS_PROFILE
	];
	for (const text of texts) {
		// "Nobody at the club approves new members." is the one line about it, and it denies it.
		expect(text).not.toMatch(
			/approved|verified by|hidden players|\brecord|\bconfirm|some members/i
		);
	}
});
