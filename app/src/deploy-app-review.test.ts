import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkApp } from '../scripts/deploy-app.mjs';

// Defects found in review of scripts/deploy-app.mjs (frontend#450). Every id, digest and time
// here is made up.

const script = resolve(import.meta.dirname, '../scripts/deploy-app.mjs');

const DIGEST = `sha256:${'c'.repeat(64)}`;
const EARLY = '2026-01-01T09:00:00Z';
const T10 = '2026-01-01T10:00:00Z';
const T11 = '2026-01-01T11:00:00Z';
const ACTIVE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NEWER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OLD = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const spec = (digest = DIGEST) => ({
	services: [{ name: 'web', image: { digest } }],
	workers: [{ name: 'worker', image: { digest } }],
	jobs: [{ name: 'migrate', image: { digest } }],
	static_sites: [{ name: 'app' }]
});

const app = (live: unknown = spec(), running: unknown = spec()) => [
	{
		spec: live,
		active_deployment: { id: ACTIVE, phase: 'ACTIVE', created_at: T10, spec: running }
	}
];

const listed = (id: string, phase: string, created_at: string) => ({ id, phase, created_at });

describe('checkApp, after review', () => {
	it('refuses when a newer deployment than the active one ended in ERROR', () => {
		const deployments = [listed(NEWER, 'ERROR', T11), listed(ACTIVE, 'ACTIVE', T10)];
		expect(checkApp(app(), deployments)).toEqual([
			`deployment ${NEWER} is newer than the active one and ended ERROR: its spec change is not live. Roll it back or fix it in the backend first`
		]);
	});

	it('refuses when the active deployment is not in the list', () => {
		expect(checkApp(app(), [listed(NEWER, 'ERROR', T11)])).toContain(
			`the active deployment ${ACTIVE} is not in the deployment list`
		);
	});

	it('ignores an old deployment stuck in a phase that is not final', () => {
		const deployments = [listed(ACTIVE, 'ACTIVE', T10), listed(OLD, 'UNKNOWN', EARLY)];
		expect(checkApp(app(), deployments)).toEqual([]);
	});

	it('still refuses a deployment in flight created after the active one', () => {
		const deployments = [listed(NEWER, 'BUILDING', T11), listed(ACTIVE, 'ACTIVE', T10)];
		expect(checkApp(app(), deployments)).toEqual([`deployment ${NEWER} is BUILDING`]);
	});

	it('refuses an app with no live spec and an active deployment with no spec', () => {
		const problems = checkApp(
			[{ active_deployment: { id: ACTIVE } }],
			[listed(ACTIVE, 'ACTIVE', T10)]
		);
		expect(problems).toEqual(['the app has no live spec', 'the active deployment has no spec']);
	});

	it('refuses specs with no backend components', () => {
		const empty = { static_sites: [{ name: 'app' }] };
		expect(checkApp(app(empty, empty), [listed(ACTIVE, 'ACTIVE', T10)])).toEqual([
			'the live spec has no backend components',
			"the active deployment's spec has no backend components"
		]);
	});

	it('prints a digest only as one word', () => {
		const live = spec('sha256:aa bb\n::error::x');
		const problems = checkApp(app(live, spec()), [listed(ACTIVE, 'ACTIVE', T10)]);
		expect(problems[0]).toBe(
			`services/web: the live spec names sha256:aa_bb_::error::x, the active deployment runs ${DIGEST}`
		);
	});
});

describe('the command line, through a symlink', () => {
	it('still runs, and exits 3 with no arguments', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'deploy-app-link-'));
		try {
			const link = join(dir, 'deploy-app.mjs');
			await symlink(script, link);
			const result = spawnSync(process.execPath, [link], { encoding: 'utf8' });
			expect(result.status).toBe(3);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
