/** The words about joining a club and its members (frontend#993). Made-up names only. */
import { describe, expect, it } from 'vitest';
import type { MySettings, Visibility } from '#lib/features/players/index.js';
import * as copy from './copy.js';

const CLUB = 'Osier Lane Club';
const settings = (club: Visibility, search: Visibility, nameLocked = false) =>
	({ nameLocked, privacy: { club, search } }) as MySettings;
const LISTED = settings('signed_in', 'signed_in');
const HIDDEN = settings('private', 'signed_in');
const NOT_IN_SEARCH = settings('signed_in', 'private');
const TEEN = settings('private', 'private', true);

describe('Join', () => {
	it.each([
		[
			'shows their clubs',
			LISTED,
			"Every signed-in player can see your name in the club's list of members."
		],
		[
			'hides their clubs',
			HIDDEN,
			"Your clubs are hidden, so you won't be in the club's list of members."
		],
		[
			'is not in search',
			NOT_IN_SEARCH,
			"You're not in player search, so you won't be in the club's list of members."
		],
		[
			'is aged 13 to 17',
			TEEN,
			"You won't be in the club's list of members. You can show your clubs from age 18."
		],
		[
			'has settings we could not read',
			null,
			"Your settings for clubs and player search decide whether other players see you in the club's list of members."
		]
	])('says who will see a player who %s', (_, own, line) => {
		expect(copy.joinText(CLUB, own)).toEqual({
			title: 'Join Osier Lane Club?',
			means: [line, 'Nobody at the club approves new members.']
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
		"You're a member. Your clubs are hidden, so you're not in the list."
	);
	expect(copy.unlistedNote(TEEN)).toBe(
		"You're a member. Your clubs are hidden, so you're not in the list."
	);
	expect(copy.unlistedNote(NOT_IN_SEARCH)).toBe(
		"You're a member. You're not in player search, so you're not in the list."
	);
	expect(copy.unlistedNote(LISTED)).toBeNull();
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

it('never says that the club checked its members, that some are missing, or that they may act for it', () => {
	const texts = [
		...[LISTED, HIDDEN, NOT_IN_SEARCH, TEEN, null].flatMap((own) => [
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
