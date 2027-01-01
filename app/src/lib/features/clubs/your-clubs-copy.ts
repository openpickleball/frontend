/**
 * What a row of your clubs says, on Home and Simple Home (frontend#993). Apart from `copy.ts`, so Home
 * doesn't download the strings of every club page.
 */
import type { ClubProfile } from '#lib/features/auth/index.js';

export const YOUR_CLUBS = 'Your clubs';
/** After the name of the home club. */
export const HOME_CLUB = 'Home club';
/** Under a club's name in Simple view. */
export const YOUR_HOME_CLUB = 'Your home club';
export const YOUR_CLUB = 'Your club';

/** "Fenwater, North Fen", one of them, or nothing. */
export const placeOf = ({ city, region }: Pick<ClubProfile, 'city' | 'region'>): string =>
	[city, region].filter(Boolean).join(', ');
