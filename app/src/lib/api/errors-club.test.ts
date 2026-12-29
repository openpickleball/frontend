/** The refusal of a change to a club that OPEN took down (frontend#993). */
import { expect, it } from 'vitest';
import { toAppError } from './index.js';

const refused = (code: string, message: string) =>
	toAppError({ code, message, errors: [] }, new Response(null, { status: 409 }));

it("keeps the backend's message of a 409 club_taken_down, and of no other conflict", () => {
	const message = 'OPEN moderators took this club down, so it cannot be changed.';
	expect(refused('club_taken_down', message)).toMatchObject({ kind: 'conflict', message });
	expect(refused('conflict', message).message).not.toBe(message);
	expect(refused('club_taken_down', '').message).toBe(refused('conflict', '').message);
});
