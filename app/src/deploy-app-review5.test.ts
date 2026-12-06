import { describe, expect, it } from 'vitest';
import { checkApp } from '../scripts/deploy-app.mjs';

// A finding of the verifier on scripts/deploy-app.mjs (frontend#450): an active deployment that is
// not in the deployment list. Every id, digest, time and value here is made up.

const DIGEST = `sha256:${'7'.repeat(64)}`;
const T10 = '2026-04-01T10:00:00Z';
const T11 = '2026-04-01T11:00:00Z';
const ACTIVE = '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NEWER = '88888888-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const spec = () => ({
	services: [{ name: 'web', image: { digest: DIGEST } }],
	workers: [{ name: 'worker', image: { digest: DIGEST } }],
	jobs: [{ name: 'migrate', image: { digest: DIGEST } }]
});

const app = { spec: spec(), active_deployment: { id: ACTIVE, created_at: T10, spec: spec() } };
const missing = `the active deployment ${ACTIVE} is not in the deployment list`;

describe('checkApp, active deployment not in the list', () => {
	it('reports one problem, not one per newer deployment', () => {
		const deployments = [{ id: NEWER, phase: 'ERROR', created_at: T11, spec: spec() }];
		expect(checkApp([app], deployments)).toEqual([missing]);
	});

	it('still reports a deployment in flight', () => {
		const deployments = [{ id: NEWER, phase: 'DEPLOYING', created_at: T11 }];
		expect(checkApp([app], deployments)).toEqual([`deployment ${NEWER} is DEPLOYING`, missing]);
	});
});
