import { ALPHABET } from '../domain/codes';

/** An OPEN code compared as the backend compares it: any case, with or without hyphens. */
export const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');

/** A made-up code of `width` characters: `lead`, then `counter` in the code alphabet. */
export function counterCode(counter: number, width: number, lead: string): string {
	let rest = counter;
	let tail = '';
	for (let i = 0; i < width - lead.length; i++) {
		tail = ALPHABET[rest % ALPHABET.length] + tail;
		rest = Math.floor(rest / ALPHABET.length);
	}
	return lead + tail;
}
