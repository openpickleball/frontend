/**
 * Defect: with the clubs unknown, a new club waited for a read of them, and an account that signed in
 * during that read got the other account's club and lost its own read (frontend#518). Made-up names
 * and keys only.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createApi, type Api } from '#lib/api/index.js';
import { loadAccountState, session, type ClubProfile } from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import { acceptClubInvite, createClub } from './services.js';

const club = (code: string, name: string): ClubProfile => ({
	club: code,
	name,
	city: '',
	region: ''
});
const MADE = club('C-TEST-0001', 'Osier Lane Club');
const THEIRS = club('C-TEST-0002', 'Alder Court');
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The reads of the clubs that are out, oldest first. */
let reads: ((answer: Response) => void)[];
let api: Api;

beforeEach(() => {
	reads = [];
	api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=x',
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const path = new URL(request.url).pathname;
			if (request.method === 'GET' && path === '/api/v1/clubs') {
				return new Promise<Response>((resolve) => reads.push(resolve));
			}
			if (request.method === 'POST') return json(MADE, 201);
			if (path === '/api/v1/organizer/organizers') return json([]);
			return json({ status: 200, data: [] });
		}
	});
	session.reset();
	session.apply({ status: 'signed_in', email: 'first@example.com' });
	session.clubsFailed = true;
});
afterEach(() => session.reset());

it.each([
	['a new club', () => createClub({ name: MADE.name, city: '', region: '' }, { api })],
	['an accepted invite', () => acceptClubInvite('made-up_key'.padEnd(43, '0'), [], { api })]
])('%s never reaches an account that signed in during the read', async (_, run) => {
	const outcome = run().catch((error: unknown) => error);
	await expect.poll(() => reads.length).toBe(1);
	session.apply({ status: 'signed_in', email: 'second@example.com' });
	const second = loadAccountState({ api });
	await expect.poll(() => reads.length).toBe(2);
	reads[0](json([]));
	expect(await outcome).toBeInstanceOf(AccountChanged);
	expect(session.clubs).toBeNull();
	reads[1](json([THEIRS]));
	await second;
	await expect.poll(() => session.clubs).toEqual([THEIRS]);
});
