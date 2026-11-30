import { describe, expect, it } from 'vitest';
import { AppError, createApi, type Api } from '#lib/api/index.js';
import { fetchHeadToHead, fetchPartnerStats } from './services.js';

// A client that answers every request with `status` and `body`, and keeps the paths it was asked.
// Made-up players and records.

const BASE = 'http://localhost';

function answering(status: number, body: unknown): { api: Api; asked: string[] } {
	const asked: string[] = [];
	const api = createApi({
		baseUrl: BASE,
		fetch: async (input) => {
			const url = input instanceof Request ? input.url : String(input);
			asked.push(new URL(url).pathname);
			return new Response(JSON.stringify(body), {
				status,
				headers: { 'Content-Type': 'application/json' }
			});
		}
	});
	return { api, asked };
}

const serverError = { code: 'server_error', message: 'Server error.', errors: [] };
const notFound = { code: 'not_found', message: 'Not found.', errors: [] };

describe('fetchPartnerStats', () => {
	it('reads the partners for the code, as sent', async () => {
		const { api, asked } = answering(200, {
			code: 'P-9HJD-3XKB',
			partners: [
				{
					partner: { code: 'P-T6BZ-0NQ7', display_name: 'Kit Ashdown' },
					matches_played: 38,
					wins: 24,
					losses: 14
				}
			]
		});
		expect(await fetchPartnerStats('P-9HJD-3XKB', { api })).toEqual({
			partners: [
				{
					partner: { code: 'P-T6BZ-0NQ7', displayName: 'Kit Ashdown' },
					matchesPlayed: 38,
					wins: 24,
					losses: 14
				}
			]
		});
		expect(asked).toEqual(['/api/v1/players/P-9HJD-3XKB/stats/partners']);
	});

	it('is null on a 404', async () => {
		const { api } = answering(404, notFound);
		expect(await fetchPartnerStats('P-9HJD-3XKB', { api })).toBeNull();
	});

	it('throws an AppError for any other failure', async () => {
		const { api } = answering(500, serverError);
		await expect(fetchPartnerStats('P-9HJD-3XKB', { api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('fetchHeadToHead', () => {
	it("reads the record from the first player's side against the second, as sent", async () => {
		const { api, asked } = answering(200, {
			code: 'P-4RWN-8TQX',
			opponent: { code: 'P-9HJD-3XKB', display_name: 'Oren Quill' },
			overall: { matches_played: 12, wins: 7, losses: 5 },
			singles: { matches_played: 0, wins: 0, losses: 0 },
			doubles: { matches_played: 12, wins: 7, losses: 5 }
		});
		const found = await fetchHeadToHead('P-4RWN-8TQX', 'P-9HJD-3XKB', { api });
		expect(found).toEqual({
			opponent: { code: 'P-9HJD-3XKB', displayName: 'Oren Quill' },
			overall: { matchesPlayed: 12, wins: 7, losses: 5 },
			singles: { matchesPlayed: 0, wins: 0, losses: 0 },
			doubles: { matchesPlayed: 12, wins: 7, losses: 5 }
		});
		expect(asked).toEqual(['/api/v1/players/P-4RWN-8TQX/stats/head-to-head/P-9HJD-3XKB']);
	});

	it('is null on a 404', async () => {
		const { api } = answering(404, notFound);
		expect(await fetchHeadToHead('P-4RWN-8TQX', 'P-9HJD-3XKB', { api })).toBeNull();
	});

	it('throws an AppError for any other failure', async () => {
		const { api } = answering(500, serverError);
		await expect(fetchHeadToHead('P-4RWN-8TQX', 'P-9HJD-3XKB', { api })).rejects.toBeInstanceOf(
			AppError
		);
	});
});
