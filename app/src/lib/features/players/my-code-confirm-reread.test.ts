/**
 * Review round 1, finding 2 (issue #448). Tab A shows account X's details to check. In tab B, X
 * signs out and Y signs in, with details waiting too. Tab A's "These are my details" sent `{}`
 * on Y's session and confirmed Y's details, which nobody had seen. `confirmDetails()` must read
 * the details again and send `{}` only when they are the ones on screen.
 */
import { describe, expect, it } from 'vitest';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { createMyCode } from './my-code.svelte.js';
import type { CreateMyPlayerResult, PlayerCreateIn } from './services.js';
import type { MyPlayer, SignupDetails } from './types.js';

const PLAYER: MyPlayer = {
	code: buildCode('player', '4RWN8TQ') as PlayerCode,
	displayName: 'Odile Varnum',
	firstName: 'Odile',
	division: null,
	city: '',
	region: '',
	picture: null
};

const X: SignupDetails = {
	firstName: 'Odile',
	lastName: 'Varnum',
	birthYear: 1988,
	birthMonth: 3,
	genderDivision: 'womens',
	city: '',
	region: ''
};

const Y: SignupDetails = { ...X, firstName: 'Bram', lastName: 'Selby', genderDivision: 'mens' };

function make(answers: (SignupDetails | 'none')[]) {
	const posts: PlayerCreateIn[] = [];
	let reads = 0;
	const mine = createMyCode({
		fetchMyPlayer: async () => 'none',
		fetchMySignupDetails: async () => answers[Math.min(reads++, answers.length - 1)],
		createMyPlayer: async (body: PlayerCreateIn): Promise<CreateMyPlayerResult> => {
			posts.push(body);
			return { kind: 'created', player: PLAYER };
		}
	});
	return { mine, posts };
}

describe('myCode.confirmDetails reads the details again first', () => {
	it('sends {} when they are the ones on screen', async () => {
		const { mine, posts } = make([X, { ...X }]);
		await mine.load();
		await mine.confirmDetails();
		expect(posts).toEqual([{}]);
		expect(mine.status).toBe('ready');
	});

	it('sends nothing when they changed, and shows the new ones to check', async () => {
		const { mine, posts } = make([X, Y]);
		await mine.load();
		await mine.confirmDetails();
		expect(posts).toEqual([]);
		expect(mine.status).toBe('confirm-details');
		expect(mine.signupDetails).toEqual(Y);
		expect(mine.detailProblem).toBe('Your details changed. Check them again before you confirm.');
	});

	it('sends nothing when none wait any more, and shows what a load would', async () => {
		const { mine, posts } = make([X, 'none']);
		await mine.load();
		await mine.confirmDetails();
		expect(posts).toEqual([]);
		expect(mine.status).toBe('needs-details');
		expect(mine.signupDetails).toBeNull();
	});
});
