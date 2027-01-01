/**
 * Simple Home in the code read's other states (frontend#759): the Simple layout has no nav,
 * account menu or Back to Home on Home, so Use the standard view must show below the gate's own
 * content in each, or the player has no way out. Not while the code loads. Made-up data only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { MyClubs } from '#lib/features/clubs/index.js';
import { MyRatings, myCode } from '#lib/features/players/index.js';
import SimpleHome from './simple-home.svelte';

vi.mock('./flag.js', () => ({ SIMPLE_VIEW_RELEASED: false, simpleViewOffered: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const open = () =>
	render(SimpleHome, {
		ratings: new MyRatings(async () => null),
		clubs: new MyClubs(async () => []),
		waiting: { status: 'loading', count: 0, matches: [] },
		keptDraft: () => false
	});
const wayOut = () => page.getByRole('button', { name: 'Use the standard view', exact: true });

afterEach(() => myCode.reset());

describe('Simple Home in the gate states', () => {
	it.each([
		'refused',
		'unverified',
		'mfa-required',
		'agreements-required',
		'confirm-details',
		'needs-details',
		'signed-out'
	] as const)('shows Use the standard view when the code read says %s', async (status) => {
		myCode.status = status;
		if (status === 'confirm-details') {
			myCode.signupDetails = {
				firstName: 'Wren',
				lastName: 'Hollis',
				birthYear: 1990,
				birthMonth: 4,
				genderDivision: 'womens',
				city: '',
				region: '',
				estimatedRating: null
			};
		}
		await open();
		await expect.element(wayOut()).toBeVisible();
		expect(wayOut().elements()).toHaveLength(1);
	});

	it('shows no way out while the code loads', async () => {
		myCode.status = 'loading';
		await open();
		await expect.element(page.getByText('Loading your Home…', { exact: true })).toBeVisible();
		expect(wayOut().elements()).toHaveLength(0);
	});
});
