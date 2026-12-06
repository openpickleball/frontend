import { describe, expect, it } from 'vitest';
import { checkApp } from '../scripts/deploy-app.mjs';

// Defects found in the third review of scripts/deploy-app.mjs (frontend#450). Every id, digest,
// time and value here is made up.

const DIGEST = `sha256:${'e'.repeat(64)}`;
const T10 = '2026-02-01T10:00:00Z';
const T11 = '2026-02-01T11:00:00Z';
const ACTIVE = '44444444-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const spec = (value = 'one') => ({
	name: 'made-up-app',
	services: [
		{
			name: 'web',
			image: { digest: DIGEST },
			envs: [{ key: 'MADE_UP', value, scope: 'RUN_TIME' }]
		}
	],
	workers: [{ name: 'worker', image: { digest: DIGEST } }],
	jobs: [{ name: 'migrate', image: { digest: DIGEST } }],
	static_sites: [{ name: 'app' }]
});

// The same spec as spec(), with every key in another order.
const shuffled = () => ({
	static_sites: [{ name: 'app' }],
	jobs: [{ image: { digest: DIGEST }, name: 'migrate' }],
	workers: [{ image: { digest: DIGEST }, name: 'worker' }],
	services: [
		{
			envs: [{ scope: 'RUN_TIME', value: 'one', key: 'MADE_UP' }],
			image: { digest: DIGEST },
			name: 'web'
		}
	],
	name: 'made-up-app'
});

const listedActive = { id: ACTIVE, phase: 'ACTIVE', created_at: T10, spec: spec() };
const notLive =
	'the live spec differs from what the active deployment runs: a spec change is not live. Roll it back or deploy it from the backend first';

describe('checkApp, after the third review', () => {
	it('refuses an active deployment with no id', () => {
		const app = { spec: spec(), active_deployment: { created_at: T10, spec: spec() } };
		const deployments = [
			{ phase: 'ERROR', created_at: T11, spec: spec('two') },
			{ phase: 'ACTIVE', created_at: T10, spec: spec() }
		];
		expect(checkApp([app], deployments)).toContain('the active deployment has no id');
	});

	it('refuses an active deployment with a blank id', () => {
		const app = { spec: spec(), active_deployment: { id: '  ', created_at: T10, spec: spec() } };
		const deployments = [{ id: '  ', phase: 'ACTIVE', created_at: T10, spec: spec() }];
		expect(checkApp([app], deployments)).toContain('the active deployment has no id');
	});

	it('passes a live spec equal to the active deployment spec', () => {
		const app = { spec: spec(), active_deployment: { id: ACTIVE, created_at: T10, spec: spec() } };
		expect(checkApp([app], [listedActive])).toEqual([]);
	});

	it('passes a live spec that differs from the active one only in key order', () => {
		const app = {
			spec: shuffled(),
			active_deployment: { id: ACTIVE, created_at: T10, spec: spec() }
		};
		expect(checkApp([app], [listedActive])).toEqual([]);
	});

	it('refuses a live spec with one env value the active deployment does not run', () => {
		const app = {
			spec: spec('secret-two'),
			active_deployment: { id: ACTIVE, created_at: T10, spec: spec() }
		};
		const problems = checkApp([app], [listedActive]);
		expect(problems).toEqual([notLive]);
		expect(problems.join('\n')).not.toContain('secret-two');
	});
});
