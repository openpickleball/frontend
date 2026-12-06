import { describe, expect, it } from 'vitest';
import { checkApp } from '../scripts/deploy-app.mjs';

// Defects found in the second review of scripts/deploy-app.mjs (frontend#450). Every id, digest,
// time and value here is made up.

const DIGEST = `sha256:${'d'.repeat(64)}`;
const EARLY = '2026-02-01T09:00:00Z';
const T10 = '2026-02-01T10:00:00Z';
const T11 = '2026-02-01T11:00:00Z';
const ACTIVE = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NEWER = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OLD = '33333333-cccc-4ccc-8ccc-cccccccccccc';

const spec = (value = 'one') => ({
	name: 'made-up-app',
	services: [
		{ name: 'web', image: { digest: DIGEST }, envs: [{ key: 'MADE_UP', value, scope: 'RUN_TIME' }] }
	],
	workers: [{ name: 'worker', image: { digest: DIGEST } }],
	jobs: [{ name: 'migrate', image: { digest: DIGEST } }],
	static_sites: [{ name: 'app' }]
});

// The same spec with every key in another order.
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

const app = { spec: spec(), active_deployment: { id: ACTIVE, created_at: T10, spec: spec() } };

const listed = (id: string, phase: string, created_at: string, withSpec?: unknown) => ({
	id,
	phase,
	created_at,
	...(withSpec === undefined ? {} : { spec: withSpec })
});

const active = listed(ACTIVE, 'ACTIVE', T10, spec());
const changed = `deployment ${NEWER} is newer than the active one and ended ERROR: its spec change is not live. Roll it back or fix it in the backend first`;

describe('checkApp, after the second review', () => {
	it('passes when a newer failed deployment has the same spec as the active one', () => {
		const deployments = [listed(NEWER, 'ERROR', T11, shuffled()), active];
		expect(checkApp([app], deployments)).toEqual([]);
	});

	it('passes the same case with a bare app object', () => {
		const deployments = [listed(NEWER, 'CANCELED', T11, spec()), active];
		expect(checkApp(app, deployments)).toEqual([]);
	});

	it('refuses when a newer failed deployment has another spec', () => {
		const deployments = [listed(NEWER, 'ERROR', T11, spec('two')), active];
		expect(checkApp([app], deployments)).toEqual([changed]);
		expect(checkApp(app, deployments)).toEqual([changed]);
	});

	it('never prints spec content', () => {
		const deployments = [listed(NEWER, 'ERROR', T11, spec('secret-value')), active];
		expect(checkApp([app], deployments).join('\n')).not.toContain('secret-value');
	});

	it('refuses when the newer failed deployment has no spec', () => {
		expect(checkApp([app], [listed(NEWER, 'ERROR', T11), active])).toEqual([changed]);
	});

	it('refuses when the active deployment has no spec in the list', () => {
		const deployments = [listed(NEWER, 'ERROR', T11, spec()), listed(ACTIVE, 'ACTIVE', T10)];
		expect(checkApp([app], deployments)).toEqual([changed]);
	});

	it('treats a failed deployment created at the same time as the active one as newer', () => {
		const deployments = [listed(NEWER, 'ERROR', T10, spec('two')), active];
		expect(checkApp([app], deployments)).toEqual([changed]);
	});

	it('passes an older failed deployment with another spec', () => {
		const deployments = [active, listed(OLD, 'ERROR', EARLY, spec('two'))];
		expect(checkApp([app], deployments)).toEqual([]);
	});

	it('reports one problem when the active deployment has no readable time', () => {
		const noTime = { spec: spec(), active_deployment: { id: ACTIVE, spec: spec() } };
		const deployments = [
			{ id: ACTIVE, phase: 'ACTIVE', spec: spec() },
			listed(OLD, 'ERROR', EARLY, spec('two')),
			listed(NEWER, 'SUPERSEDED', EARLY, spec('two'))
		];
		expect(checkApp([noTime], deployments)).toEqual(['the active deployment has no readable time']);
	});
});
