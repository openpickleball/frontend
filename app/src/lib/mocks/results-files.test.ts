/**
 * The mock's results file rules, through the real client. They follow the backend's
 * `create_results_file` and `get_results_file` (`apps/matches/api.py`): the form's schema, then
 * the age confirmation (422), then a recent two-factor step (403 `reauthentication_required`),
 * then who may manage the Event (404), then the size (413). The report is pending on the first
 * read and done from the next. Only made-up data: the CSV names and IDs are the mock's players.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, createApi } from '../api';
import { buildCode } from '../domain/codes';
import {
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS,
	TWO_FACTOR_EMAIL
} from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const BASE = 'http://localhost';
const EVENT = 'E-SEED-0002';

function browser() {
	const jar = new Map<string, string>();
	const fetchWithJar: typeof fetch = async (input, init) => {
		const response = await fetch(input, init);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies });
}

type Api = ReturnType<typeof browser>;

/** Signs in, as the only account of this browser session. */
async function signIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = browser();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}

const player = (key: string) => PLAYERS.find((p) => p.key === key)!;
const tamsin = player('tamsin');
const oren = player('oren');
const bea = player('bea');
const kit = player('kit');

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';

/** A singles row: Team A's player, Team B's player, the date and one game. */
function singles(a: { name: string; id: string }, b: { name: string; id: string }, date: string) {
	return `S,RALLY,Made-up Round,${date},${a.name},${a.id},,,${b.name},${b.id},,,11,7,,,,,,,,`;
}

const good = singles(
	{ name: tamsin.displayName, id: tamsin.code },
	{ name: oren.displayName, id: oren.code },
	'2026-10-10'
);
const badDate = singles(
	{ name: bea.displayName, id: bea.code },
	{ name: kit.displayName, id: kit.code },
	'10/10/2026'
);
const unknownId = buildCode('player', 'ZZZZZZZ');
const unknown = singles(
	{ name: bea.displayName, id: bea.code },
	{ name: 'Pat Example', id: unknownId },
	'2026-10-10'
);
const misnamed = singles(
	{ name: 'Pat Example', id: kit.code },
	{ name: bea.displayName, id: bea.code },
	'2026-10-11'
);

type Fields = {
	text?: string;
	players13?: string | null;
	gameTarget?: string;
	location?: string;
	file?: Blob | null;
};

function upload(api: Api, fields: Fields = {}, event = EVENT) {
	const form = new FormData();
	const file = fields.file === undefined ? new Blob([fields.text ?? '']) : fields.file;
	if (file) form.set('file', file, 'results.csv');
	if (fields.players13 !== null) form.set('players_13_or_older', fields.players13 ?? 'true');
	if (fields.gameTarget) form.set('game_target', fields.gameTarget);
	if (fields.location !== undefined) form.set('location', fields.location);
	return api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: event } },
		body: {} as never,
		bodySerializer: () => form
	});
}

function read(api: Api, code: string) {
	return api.open.GET('/api/v1/organizer/results-files/{code}', {
		params: { path: { code } }
	});
}

const ageSteps = () => mockStore.ageSteps();

const csv = (...rows: string[]) => [HEADER, ...rows].join('\n');

describe('POST organizer/events/{code}/results-files', () => {
	it('accepts a file as pending, with its game target and location', async () => {
		const api = await signIn(MANAGER_EMAIL);
		const { data, response } = await upload(api, {
			text: csv(good),
			gameTarget: '15',
			location: 'Made-up Courts'
		});
		expect(response.status).toBe(202);
		expect(data).toMatchObject({
			event: EVENT,
			status: 'pending',
			error: null,
			recorded: 0,
			duplicates: 0,
			failed: 0,
			game_target: 15,
			location: 'Made-up Courts',
			processed_at: null,
			rows: []
		});
	});

	it('needs the CSRF token', async () => {
		await signIn(MANAGER_EMAIL);
		const response = await fetch(`${BASE}/api/v1/organizer/events/${EVENT}/results-files`, {
			method: 'POST',
			body: new FormData()
		});
		expect(response.status).toBe(403);
	});

	it('refuses an upload without the age confirmation first, even with an old step', async () => {
		const api = await signIn(MANAGER_EMAIL);
		ageSteps();
		const { error, response } = await upload(api, { text: csv(good), players13: 'false' });
		expect(response.status).toBe(422);
		expect(error).toMatchObject({
			errors: [{ field: 'form.players_13_or_older', code: 'confirmation_required' }]
		});
	});

	it('refuses a missing file or confirmation, a bad game target and a long location', async () => {
		const api = await signIn(MANAGER_EMAIL);
		const { error, response } = await upload(api, {
			file: null,
			players13: null,
			gameTarget: '12',
			location: 'x'.repeat(201)
		});
		expect(response.status).toBe(422);
		const fields = (error as { errors: { field: string }[] }).errors.map((e) => e.field);
		expect(fields.sort()).toEqual([
			'form.file',
			'form.game_target',
			'form.location',
			'form.players_13_or_older'
		]);
	});

	it('asks for a recent two-factor step before looking up the Event', async () => {
		const api = await signIn(MANAGER_EMAIL);
		ageSteps();
		for (const event of [EVENT, 'E-NONE-0000']) {
			const { error, response } = await upload(api, { text: csv(good) }, event);
			expect(response.status).toBe(403);
			expect(error).toMatchObject({ code: 'reauthentication_required' });
		}
	});

	it('takes a code reauthentication as the step', async () => {
		const api = await signIn(MANAGER_EMAIL);
		ageSteps();
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		const { response } = await upload(api, { text: csv(good) });
		expect(response.status).toBe(202);
	});

	it('does not take a password reauthentication for an account with two-factor', async () => {
		const api = await signIn(MANAGER_EMAIL);
		ageSteps();
		await api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
			params: allauthParams,
			body: { password: MOCK_PASSWORD }
		});
		const { response } = await upload(api, { text: csv(good) });
		expect(response.status).toBe(403);
	});

	it('is the same 404 for an unknown Event and for anyone who may not manage it', async () => {
		const manager = await signIn(MANAGER_EMAIL);
		expect((await upload(manager, { text: csv(good) }, 'E-NONE-0000')).response.status).toBe(404);
		// A member without two-factor may not manage Events, and nobody else may either.
		for (const email of [ORGANIZER_EMAIL, TWO_FACTOR_EMAIL]) {
			const api = await signIn(email);
			expect((await upload(api, { text: csv(good) })).response.status, email).toBe(404);
		}
	});

	it('refuses a file over 1 MiB with 413', async () => {
		const api = await signIn(MANAGER_EMAIL);
		const big = new Blob([csv(good), '\n', ' '.repeat(1_048_576)]);
		const { error, response } = await upload(api, { file: big });
		expect(response.status).toBe(413);
		expect(error).toMatchObject({ code: 'too_large' });
	});

	it('marks the Event as having an upload', async () => {
		const api = await signIn(MANAGER_EMAIL);
		await upload(api, { text: csv(good) });
		expect(mockStore.state.events.find((e) => e.code === EVENT)?.hasUploads).toBe(true);
	});
});

describe('GET organizer/results-files/{code}', () => {
	async function uploaded(text: string, api?: Api) {
		const client = api ?? (await signIn(MANAGER_EMAIL));
		const { data } = await upload(client, { text });
		return { api: client, code: data!.code };
	}

	it('is pending on the first read, then done with every row', async () => {
		const { api, code } = await uploaded(csv(good, badDate, unknown, misnamed));
		const first = await read(api, code);
		expect(first.data?.status).toBe('pending');
		const second = await read(api, code);
		expect(second.data).toMatchObject({
			status: 'done',
			error: null,
			recorded: 2,
			duplicates: 0,
			failed: 2
		});
		expect(second.data?.processed_at).not.toBeNull();
		const rows = second.data!.rows;
		expect(rows.map((r) => [r.row, r.sequence, r.result])).toEqual([
			[2, 1, 'recorded'],
			[3, 2, 'failed'],
			[4, 3, 'failed'],
			[5, 4, 'recorded']
		]);
		expect(rows[0].match).toMatch(/^M-/);
		expect(rows[1].issues).toEqual([
			{ columns: ['date'], code: 'invalid_date', message: 'Enter the date as YYYY-MM-DD.' }
		]);
		expect(rows[2].issues).toEqual([
			{ columns: ['playerB1Id'], code: 'unknown_player', message: expect.any(String) }
		]);
		expect(rows[3].warnings).toEqual([
			{ columns: ['playerA1'], code: 'name_mismatch', message: expect.any(String) }
		]);
	});

	it('shows some rows while pending, with counts that match them', async () => {
		const { api, code } = await uploaded(csv(good, badDate, unknown, misnamed));
		const { data } = await read(api, code);
		expect(data!.rows.length).toBeGreaterThan(0);
		expect(data!.rows.length).toBeLessThan(4);
		expect(data!.recorded + data!.duplicates + data!.failed).toBe(data!.rows.length);
	});

	it('never repeats a name or a player ID', async () => {
		const { api, code } = await uploaded(csv(good, unknown, misnamed));
		await read(api, code);
		const text = JSON.stringify((await read(api, code)).data);
		for (const value of ['Pat Example', unknownId, tamsin.code, tamsin.displayName]) {
			expect(text).not.toContain(value);
		}
	});

	it('reports a row of an earlier upload as a duplicate, with its match', async () => {
		const first = await uploaded(csv(good));
		await read(first.api, first.code);
		const recorded = (await read(first.api, first.code)).data!.rows[0].match;
		const again = await uploaded(csv(good), first.api);
		await read(again.api, again.code);
		const { data } = await read(again.api, again.code);
		expect(data).toMatchObject({ recorded: 0, duplicates: 1, failed: 0 });
		expect(data!.rows[0]).toMatchObject({ result: 'duplicate', match: recorded });
	});

	it.each([
		['bad_header', 'matchType,scoreType\nS,RALLY'],
		['no_rows', HEADER],
		['too_many_rows', csv(...Array.from({ length: 1001 }, () => good))]
	])('fails the whole file with %s', async (code, text) => {
		const { api, code: file } = await uploaded(text);
		await read(api, file);
		const { data } = await read(api, file);
		expect(data).toMatchObject({ status: 'failed', error: code, rows: [] });
	});

	it('fails a file that is not UTF-8', async () => {
		const api = await signIn(MANAGER_EMAIL);
		const bytes = new Uint8Array([0xff, 0xfe, 0x41]);
		const { data } = await upload(api, { file: new Blob([bytes]) });
		await read(api, data!.code);
		expect((await read(api, data!.code)).data).toMatchObject({
			status: 'failed',
			error: 'not_utf8'
		});
	});

	it('is the same 404 for anyone but the uploader, and for an unknown code', async () => {
		const { code } = await uploaded(csv(good));
		const other = await signIn(TWO_FACTOR_EMAIL);
		expect((await read(other, code)).response.status).toBe(404);
		const manager = await signIn(MANAGER_EMAIL);
		expect((await read(manager, 'F-NONE-0000')).response.status).toBe(404);
	});

	it('reads the code in any case, with or without hyphens', async () => {
		const { api, code } = await uploaded(csv(good));
		const loose = code.toLowerCase().replaceAll('-', '');
		expect((await read(api, loose)).response.status).toBe(200);
	});
});
