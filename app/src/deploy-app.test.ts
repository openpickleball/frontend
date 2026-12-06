import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkApp, deploymentId, deploymentStatus, errorDetails } from '../scripts/deploy-app.mjs';

// The decisions of the release workflow (.github/workflows/deploy-app.yml, frontend#450), on
// doctl's JSON shapes. Every id, digest and commit here is made up.

const script = resolve(import.meta.dirname, '../scripts/deploy-app.mjs');

const WEB = `sha256:${'a'.repeat(64)}`;
const OTHER = `sha256:${'b'.repeat(64)}`;
const COMMIT = '1'.repeat(40);
const OLD_COMMIT = '2'.repeat(40);
const ACTIVE_ID = '11111111-1111-4111-8111-111111111111';
const NEW_ID = '22222222-2222-4222-8222-222222222222';

type Spec = {
	services?: { name: string; image?: { digest?: string } }[];
	workers?: { name: string; image?: { digest?: string } }[];
	jobs?: { name: string; image?: { digest?: string } }[];
	static_sites?: { name: string }[];
};

const spec = (digest = WEB): Spec => ({
	services: [{ name: 'web', image: { digest } }],
	workers: [
		{ name: 'worker', image: { digest } },
		{ name: 'beat', image: { digest } }
	],
	jobs: [{ name: 'migrate', image: { digest } }],
	static_sites: [{ name: 'app' }]
});

type App = {
	id: string;
	spec: Spec;
	active_deployment?: { id: string; phase: string; spec: Spec };
	in_progress_deployment?: { id: string; phase: string } | null;
	pending_deployment?: { id: string; phase: string } | null;
};

const app = (overrides: Partial<App> = {}): App => ({
	id: '33333333-3333-4333-8333-333333333333',
	spec: spec(),
	active_deployment: { id: ACTIVE_ID, phase: 'ACTIVE', spec: spec() },
	...overrides
});

const deployment = (id: string, phase: string, commit?: string) => ({
	id,
	phase,
	created_at: '2026-01-01T00:00:00Z',
	cause: 'manual',
	static_sites: commit === undefined ? [] : [{ name: 'app', source_commit_hash: commit }]
});

// Older than the active deployment, so a failed one among them does not block a release.
const older = (entry: ReturnType<typeof deployment>) => ({
	...entry,
	created_at: '2025-12-31T00:00:00Z'
});

const history = [
	deployment(ACTIVE_ID, 'ACTIVE', OLD_COMMIT),
	older(deployment('44444444-4444-4444-8444-444444444444', 'SUPERSEDED', OLD_COMMIT)),
	older(deployment('55555555-5555-4555-8555-555555555555', 'ERROR')),
	older(deployment('66666666-6666-4666-8666-666666666666', 'CANCELED'))
];

describe('checkApp', () => {
	it('passes an app whose live spec matches its active deployment, with nothing in flight', () => {
		expect(checkApp([app()], history)).toEqual([]);
	});

	it('accepts a bare app object and a bare deployment object', () => {
		expect(checkApp(app(), deployment(ACTIVE_ID, 'ACTIVE', OLD_COMMIT))).toEqual([]);
	});

	it('refuses an app with a deployment in progress', () => {
		const problems = checkApp(
			[app({ in_progress_deployment: { id: NEW_ID, phase: 'BUILDING' } })],
			history
		);
		expect(problems).toEqual([`deployment ${NEW_ID} is in progress (BUILDING)`]);
	});

	it('refuses an app with a pending deployment', () => {
		const problems = checkApp(
			[app({ pending_deployment: { id: NEW_ID, phase: 'PENDING_BUILD' } })],
			history
		);
		expect(problems).toEqual([`deployment ${NEW_ID} is pending (PENDING_BUILD)`]);
	});

	it('ignores a null in-progress or pending deployment', () => {
		expect(
			checkApp([app({ in_progress_deployment: null, pending_deployment: null })], history)
		).toEqual([]);
	});

	it.each(['UNKNOWN', 'PENDING_BUILD', 'BUILDING', 'PENDING_DEPLOY', 'DEPLOYING'])(
		'refuses a listed deployment in phase %s',
		(phase) => {
			const problems = checkApp([app()], [deployment(NEW_ID, phase), ...history]);
			expect(problems).toEqual([`deployment ${NEW_ID} is ${phase}`]);
		}
	);

	it('refuses a listed deployment with no phase', () => {
		const problems = checkApp([app()], [{ id: NEW_ID }, ...history]);
		expect(problems).toEqual([`deployment ${NEW_ID} is UNKNOWN`]);
	});

	it('refuses an app with no active deployment', () => {
		const problems = checkApp([app({ active_deployment: undefined })], []);
		expect(problems).toEqual(['the app has no active deployment']);
	});

	it('refuses a live spec whose backend digest differs from the active deployment', () => {
		const live = spec();
		live.workers = [
			{ name: 'worker', image: { digest: OTHER } },
			{ name: 'beat', image: { digest: WEB } }
		];
		const problems = checkApp([app({ spec: live })], history);
		expect(problems).toEqual([
			`workers/worker: the live spec names ${OTHER}, the active deployment runs ${WEB}`
		]);
	});

	it('checks services and jobs too', () => {
		const problems = checkApp([app({ spec: spec(OTHER) })], history);
		expect(problems).toEqual([
			`services/web: the live spec names ${OTHER}, the active deployment runs ${WEB}`,
			`workers/worker: the live spec names ${OTHER}, the active deployment runs ${WEB}`,
			`workers/beat: the live spec names ${OTHER}, the active deployment runs ${WEB}`,
			`jobs/migrate: the live spec names ${OTHER}, the active deployment runs ${WEB}`
		]);
	});

	it('refuses a component the active deployment does not have', () => {
		const active = spec();
		active.jobs = [];
		const problems = checkApp(
			[app({ active_deployment: { id: ACTIVE_ID, phase: 'ACTIVE', spec: active } })],
			history
		);
		expect(problems).toEqual(['jobs/migrate is in the live spec but not in the active deployment']);
	});

	it('refuses a component the live spec does not have', () => {
		const live = spec();
		delete live.services;
		const problems = checkApp([app({ spec: live })], history);
		expect(problems).toEqual(['services/web is in the active deployment but not in the live spec']);
	});

	it('refuses a backend component with no image digest', () => {
		const live = spec();
		const active = spec();
		live.services = [{ name: 'web', image: {} }];
		active.services = [{ name: 'web', image: {} }];
		const problems = checkApp(
			[app({ spec: live, active_deployment: { id: ACTIVE_ID, phase: 'ACTIVE', spec: active } })],
			history
		);
		expect(problems).toEqual(['services/web has no image digest']);
	});

	it('reports every problem at once', () => {
		const problems = checkApp(
			[app({ spec: spec(OTHER), in_progress_deployment: { id: NEW_ID, phase: 'DEPLOYING' } })],
			[deployment(NEW_ID, 'DEPLOYING'), ...history]
		);
		expect(problems).toHaveLength(6);
	});

	it('refuses output that is not an app', () => {
		expect(checkApp([], history)).toEqual(['doctl returned no app']);
		expect(checkApp(null, history)).toEqual(['doctl returned no app']);
	});
});

describe('deploymentId', () => {
	it('reads the id from an array of one deployment', () => {
		expect(deploymentId([deployment(NEW_ID, 'PENDING_BUILD')])).toBe(NEW_ID);
	});

	it('reads the id from a bare deployment', () => {
		expect(deploymentId(deployment(NEW_ID, 'PENDING_BUILD'))).toBe(NEW_ID);
	});

	it('returns null when there is no id', () => {
		expect(deploymentId([])).toBeNull();
		expect(deploymentId({ errors: [{ detail: 'nope' }] })).toBeNull();
		expect(deploymentId(null)).toBeNull();
	});

	it('returns null for an id that is not a deployment id', () => {
		expect(deploymentId({ id: '$(touch x)' })).toBeNull();
		expect(deploymentId({ id: 42 })).toBeNull();
	});
});

describe('errorDetails', () => {
	it('returns the detail of each error', () => {
		const output = { errors: [{ detail: 'app not found' }, { detail: 'try again' }] };
		expect(errorDetails(output)).toEqual(['app not found', 'try again']);
	});

	it('accepts an array of error objects', () => {
		expect(errorDetails([{ errors: [{ detail: 'app not found' }] }])).toEqual(['app not found']);
	});

	it('puts each detail on one line', () => {
		expect(errorDetails({ errors: [{ detail: 'one\ntwo\r\nthree' }] })).toEqual(['one two three']);
	});

	it('returns nothing else of the output', () => {
		const output = [{ id: NEW_ID, spec: { envs: [{ key: 'SECRET', value: 'EV[1:abc]' }] } }];
		expect(errorDetails(output)).toEqual([]);
		expect(errorDetails({ errors: [{ code: 'x' }, 'text'] })).toEqual([]);
		expect(errorDetails(null)).toEqual([]);
	});
});

describe('deploymentStatus', () => {
	it('is live when ACTIVE with the tagged commit', () => {
		expect(deploymentStatus([deployment(NEW_ID, 'ACTIVE', COMMIT)], COMMIT)).toEqual({
			id: NEW_ID,
			phase: 'ACTIVE',
			builtCommit: COMMIT,
			outcome: 'live'
		});
	});

	it('accepts a bare deployment object', () => {
		expect(deploymentStatus(deployment(NEW_ID, 'ACTIVE', COMMIT), COMMIT).outcome).toBe('live');
	});

	it('is the wrong commit when ACTIVE with another commit', () => {
		expect(deploymentStatus([deployment(NEW_ID, 'ACTIVE', OLD_COMMIT)], COMMIT)).toEqual({
			id: NEW_ID,
			phase: 'ACTIVE',
			builtCommit: OLD_COMMIT,
			outcome: 'wrong-commit'
		});
	});

	it('is the wrong commit when ACTIVE with no app commit', () => {
		expect(deploymentStatus([deployment(NEW_ID, 'ACTIVE')], COMMIT)).toEqual({
			id: NEW_ID,
			phase: 'ACTIVE',
			builtCommit: null,
			outcome: 'wrong-commit'
		});
	});

	it('reads the commit of the app static site only', () => {
		const other = {
			...deployment(NEW_ID, 'ACTIVE'),
			static_sites: [
				{ name: 'docs', source_commit_hash: COMMIT },
				{ name: 'app', source_commit_hash: OLD_COMMIT }
			]
		};
		expect(deploymentStatus(other, COMMIT).outcome).toBe('wrong-commit');
	});

	it.each(['ERROR', 'CANCELED', 'SUPERSEDED'])('has failed when %s', (phase) => {
		expect(deploymentStatus([deployment(NEW_ID, phase, COMMIT)], COMMIT).outcome).toBe('failed');
	});

	it.each(['UNKNOWN', 'PENDING_BUILD', 'BUILDING', 'PENDING_DEPLOY', 'DEPLOYING'])(
		'is waiting when %s',
		(phase) => {
			expect(deploymentStatus([deployment(NEW_ID, phase)], COMMIT).outcome).toBe('waiting');
		}
	);

	it('is waiting when doctl returns no deployment', () => {
		expect(deploymentStatus([], COMMIT)).toEqual({
			id: null,
			phase: 'UNKNOWN',
			builtCommit: null,
			outcome: 'waiting'
		});
	});
});

describe('the command line', () => {
	let dir: string;

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'deploy-app-'));
	});

	afterEach(async () => {
		await rm(dir, { recursive: true, force: true });
	});

	const file = async (name: string, value: unknown) => {
		const path = join(dir, name);
		await writeFile(path, typeof value === 'string' ? value : JSON.stringify(value));
		return path;
	};

	const run = (...args: string[]) => {
		const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
		return { code: result.status, stdout: result.stdout, stderr: result.stderr };
	};

	it('check exits 0 for a ready app', async () => {
		const result = run('check', await file('app.json', [app()]), await file('d.json', history));
		expect(result.code).toBe(0);
		expect(result.stdout).toBe('');
	});

	it('check exits 1 and names each problem', async () => {
		const live = app({ in_progress_deployment: { id: NEW_ID, phase: 'BUILDING' } });
		const result = run('check', await file('app.json', [live]), await file('d.json', history));
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(`deployment ${NEW_ID} is in progress (BUILDING)`);
	});

	it('id prints the deployment id', async () => {
		const result = run('id', await file('out.json', [deployment(NEW_ID, 'PENDING_BUILD')]));
		expect(result).toEqual({ code: 0, stdout: `${NEW_ID}\n`, stderr: '' });
	});

	it('id exits 1 when there is no id', async () => {
		const result = run('id', await file('out.json', []));
		expect(result.code).toBe(1);
		expect(result.stdout).toBe('');
	});

	it('error prints each detail on its own line', async () => {
		const out = await file('out.json', { errors: [{ detail: 'app not found' }] });
		expect(run('error', out)).toEqual({ code: 0, stdout: 'app not found\n', stderr: '' });
	});

	it('error says so when there is no detail, and prints nothing of the output', async () => {
		const out = await file('out.json', [{ spec: { envs: [{ value: 'EV[1:secret]' }] } }]);
		const result = run('error', out);
		expect(result.code).toBe(0);
		expect(result.stdout).toBe('doctl gave no error detail\n');
		expect(result.stdout + result.stderr).not.toContain('secret');
	});

	it('status exits 0 and prints the line when live', async () => {
		const out = await file('d.json', [deployment(NEW_ID, 'ACTIVE', COMMIT)]);
		const result = run('status', out, '--commit', COMMIT);
		expect(result.code).toBe(0);
		expect(result.stdout).toBe(`${NEW_ID} ACTIVE ${COMMIT}\n`);
	});

	it('status exits 1 for the wrong commit', async () => {
		const out = await file('d.json', [deployment(NEW_ID, 'ACTIVE')]);
		const result = run('status', out, '--commit', COMMIT);
		expect(result.code).toBe(1);
		expect(result.stdout).toBe(`${NEW_ID} ACTIVE none\n`);
	});

	it('status exits 1 for a failed deployment', async () => {
		const out = await file('d.json', [deployment(NEW_ID, 'ERROR')]);
		expect(run('status', out, '--commit', COMMIT).code).toBe(1);
	});

	it('status exits 2 while waiting', async () => {
		const out = await file('d.json', [deployment(NEW_ID, 'BUILDING')]);
		const result = run('status', out, '--commit', COMMIT);
		expect(result.code).toBe(2);
		expect(result.stdout).toBe(`${NEW_ID} BUILDING none\n`);
	});

	it.each(['check', 'id', 'error', 'status'])(
		'%s exits 3 on a file that does not parse, and prints none of it',
		async (command) => {
			const bad = await file('bad.json', 'not json: EV[1:secret]');
			const args =
				command === 'check' ? [bad, bad] : command === 'status' ? [bad, '--commit', COMMIT] : [bad];
			const result = run(command, ...args);
			expect(result.code).toBe(3);
			expect(result.stdout).toBe('');
			expect(result.stderr).not.toContain('secret');
		}
	);

	it('exits 3 on a missing file', () => {
		expect(run('id', join(dir, 'missing.json')).code).toBe(3);
	});

	it('exits 3 on an unknown command or missing arguments', () => {
		expect(run('deploy').code).toBe(3);
		expect(run('check').code).toBe(3);
		expect(run('status', 'x.json').code).toBe(3);
	});
});
