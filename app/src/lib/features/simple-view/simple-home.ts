/** Simple Home's words (frontend#759). */

/** "Hello, {first name}", else the display name, else "Hello" alone. */
export function greeting(firstName: string, displayName: string | null): string {
	const name = firstName.trim() || displayName?.trim() || '';
	return name ? `Hello, ${name}` : 'Hello';
}

/** The waiting notice: how many matches wait for the player to check. */
export function waitingText(count: number): string {
	return count === 1
		? '1 match is waiting for you to check.'
		: `${count} matches are waiting for you to check.`;
}
