import { describe, expect, it } from 'vitest';
import { checkApp } from '../scripts/deploy-app.mjs';

// A misleading message found in the live drive after the third review of scripts/deploy-app.mjs
// (frontend#450). Every id, digest, time and value here is made up.

const DIGEST = `sha256:${'f'.repeat(64)}`;
const T10 = '2026-03-01T10:00:00Z';
const T11 = '2026-03-01T11:00:00Z';
const LISTED = '55555555-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NEWER = '66666666-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const spec = (value = 'one') => ({
	services: [
		{
			name: 'web',
			image: { digest: DIGEST },
			envs: [{ key: 'MADE_UP', value, scope: 'RUN_TIME' }]
		}
	],
	workers: [{ name: 'worker', image: { digest: DIGEST } }],
	jobs: [{ name: 'migrate', image: { digest: DIGEST } }]
});

const app = { spec: spec(), active_deployment: { created_at: T10, spec: spec() } };

describe('checkApp, active deployment with no id', () => {
	it('reports only that the active deployment has no id', () => {
		const deployments = [
			{ id: NEWER, phase: 'ERROR', created_at: T11, spec: spec('two') },
			{ id: LISTED, phase: 'ACTIVE', created_at: T10, spec: spec() }
		];
		expect(checkApp([app], deployments)).toEqual(['the active deployment has no id']);
	});

	it('still reports a deployment in flight', () => {
		const deployments = [
			{ id: NEWER, phase: 'BUILDING', created_at: T11 },
			{ id: LISTED, phase: 'ACTIVE', created_at: T10, spec: spec() }
		];
		expect(checkApp([app], deployments)).toEqual([
			`deployment ${NEWER} is BUILDING`,
			'the active deployment has no id'
		]);
	});
});
