/**
 * For tests only. The made-up player and sign-up details the `myCode` tests share. Each test
 * builds its own backend, so no state is kept here.
 */
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import type { MyPlayer, SignupDetails } from '../types.js';

export function player(firstName = 'Odile', displayName = 'Odile Varnum'): MyPlayer {
	return {
		code: buildCode('player', '4RWN8TQ') as PlayerCode,
		displayName,
		firstName,
		division: null,
		city: '',
		region: '',
		picture: null
	};
}

/** The details a player is shown to check, with no player yet. */
export const SHOWN: SignupDetails = {
	firstName: 'Odile',
	lastName: 'Varnum',
	birthYear: 1988,
	birthMonth: 3,
	genderDivision: 'womens',
	city: '',
	region: '',
	estimatedRating: null
};
