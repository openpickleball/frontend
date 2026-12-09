import { MONTHS, type CityInput } from '#lib/domain/index.js';
import type { MyProfile } from './types.js';

/** The words for a detail that has no value. */
export const NOT_SET = 'Not set';

/** "March 1990", from the birth month (1 to 12) and year. */
export function birthText(month: number, year: number): string {
	const label = MONTHS[month - 1]?.label;
	return label ? `${label} ${year}` : String(year);
}

/** The gender division in words. Anything but `mens` or `womens` is not set. */
export function genderText(division: string): string {
	if (division === 'mens') return "Men's";
	if (division === 'womens') return "Women's";
	return NOT_SET;
}

/**
 * The line under a player's name: "Men's division · Age group 35+", or whichever of the two the
 * backend sent, or empty. A null field leaves no gap and no placeholder.
 */
export function divisionAndAgeText(player: {
	genderDivision: string | null;
	ageGroup: string | null;
}): string {
	return [
		player.genderDivision ? `${genderText(player.genderDivision)} division` : '',
		player.ageGroup ? `Age group ${player.ageGroup}` : ''
	]
		.filter(Boolean)
		.join(' · ');
}

/**
 * The city field's value for the stored place: "City, Region", or whichever of the two is set,
 * or empty. The backend takes them apart, so a region can be stored with no city. A stored place
 * counts as picked, so saving it unchanged sends it again.
 */
export function placeInput({ city, region }: Pick<MyProfile, 'city' | 'region'>): CityInput {
	if (!city && !region) return { text: '', chosen: null };
	return { text: [city, region].filter(Boolean).join(', '), chosen: { city, region } };
}

/** The toast after a new picture is saved. */
export const PICTURE_SAVED = 'Picture saved';
/** The toast after the picture is removed. */
export const PICTURE_REMOVED = 'Picture removed';
/** A 403 on a picture change: the backend does not let this player add one now. */
export const PICTURE_FORBIDDEN = "You can't add a picture right now.";
/** A 413 or 422: the backend could not use the file. */
export const PICTURE_UNUSABLE = "We couldn't use this picture. Choose a JPEG, PNG or WebP photo.";
/** The browser could not decode the chosen file. Nothing is sent. */
export const PICTURE_UNREADABLE = "We can't open this picture. Choose a JPEG, PNG or WebP photo.";
/** A 5xx, such as a 503 while pictures cannot be stored. */
export const PICTURE_UNAVAILABLE = "We couldn't save your picture. Try again later.";

/** A 429, with when to try again in a few plain words ("in 2 hours"). */
export function pictureThrottled(wait: string): string {
	return `Too many picture changes today. Try again ${wait}.`;
}
