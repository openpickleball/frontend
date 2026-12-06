/**
 * Measured on origin/main (plan `accept-agreement-versions`): `failureStatus` mapped every 403
 * other than `mfa_required` to `unverified`, so a player held for new agreement versions (backend
 * ADR 0082) was told to verify their email. A 403 `agreements_required` has its own status.
 */
import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { createMyCode } from './my-code.svelte.js';

const agreementsRequired = () =>
	new AppError({
		kind: 'forbidden',
		status: 403,
		code: 'agreements_required',
		message: 'Accept the updated terms at the top of the page, then try again.',
		fields: {}
	});

describe('myCode on a 403 agreements_required', () => {
	it('is agreements-required when reading the player is refused', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => {
				throw agreementsRequired();
			}
		});
		await mine.load();
		expect(mine.status).toBe('agreements-required');
		expect(mine.code).toBeNull();
	});

	it('is agreements-required when reading the waiting details is refused', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			fetchMySignupDetails: async () => {
				throw agreementsRequired();
			}
		});
		await mine.load();
		expect(mine.status).toBe('agreements-required');
	});

	it('is agreements-required when creating the player is refused', async () => {
		const mine = createMyCode({
			fetchMyPlayer: async () => 'none',
			fetchMySignupDetails: async () => 'none',
			createMyPlayer: async () => {
				throw agreementsRequired();
			}
		});
		await mine.load();
		await mine.submitDetails({ first_name: 'Fern' });
		expect(mine.status).toBe('agreements-required');
	});
});
