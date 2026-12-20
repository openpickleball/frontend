import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyExceptions, checkExceptions, readAudit } from '../scripts/audit-dependencies.mjs';

// The dependency audit (.github/workflows/audit.yml, frontend#468), on the JSON pnpm prints.
// Every package and advisory here is made up.

const script = resolve(import.meta.dirname, '../scripts/audit-dependencies.mjs');

const TODAY = '2026-06-15';
const ID = 'GHSA-2222-3333-4444';
const OTHER_ID = 'GHSA-5555-6666-7777';

const advisory = (overrides: Record<string, unknown> = {}) => ({
	findings: [{ version: '1.0.0', paths: ['.>made-up-package'] }],
	title: 'A made-up problem',
	module_name: 'made-up-package',
	vulnerable_versions: '<1.0.1',
	patched_versions: '>=1.0.1',
	severity: 'high',
	github_advisory_id: ID,
	url: `https://github.com/advisories/${ID}`,
	...overrides
});

type Advisory = ReturnType<typeof advisory>;

/** What pnpm prints, with counts that match the advisories unless a test gives its own. */
const report = (advisories: Advisory[], counts: Record<string, unknown> = {}) => {
	const vulnerabilities: Record<string, unknown> = {};
	for (const severity of ['info', 'low', 'moderate', 'high', 'critical']) {
		vulnerabilities[severity] = advisories.filter((a) => a.severity === severity).length;
	}
	return JSON.stringify({
		advisories: Object.fromEntries(advisories.map((a, index) => [String(1000 + index), a])),
		metadata: { vulnerabilities: { ...vulnerabilities, ...counts } }
	});
};

/** A lockfile with one package from the npm registry. */
const LOCK = `lockfileVersion: '9.0'

packages:

  made-up-package@1.0.0:
    resolution: {integrity: sha512-bWFkZSB1cA==}

snapshots:

  made-up-package@1.0.0: {}
`;

const exception = (overrides: Record<string, unknown> = {}) => ({
	id: ID,
	package: 'made-up-package',
	project: 'app',
	reason: 'The vulnerable function is never called.',
	expires: '2026-12-31',
	...overrides
});

describe('readAudit', () => {
	it('reads a clean audit', () => {
		expect(readAudit({ status: 0, stdout: report([]) })).toEqual({ advisories: [] });
	});

	it('reads an advisory with what a finding prints', () => {
		expect(readAudit({ status: 1, stdout: report([advisory()]) })).toEqual({
			advisories: [
				{
					id: ID,
					package: 'made-up-package',
					severity: 'high',
					blocking: true,
					versions: '1.0.0',
					patched: '>=1.0.1',
					url: `https://github.com/advisories/${ID}`
				}
			]
		});
	});

	it.each([
		['info', false],
		['low', false],
		['moderate', false],
		['high', true],
		['critical', true],
		['catastrophic', true],
		['HIGH', true],
		[undefined, true]
	])('for severity %s, blocking is %s', (severity, blocking) => {
		const result = readAudit({ status: 1, stdout: report([advisory({ severity })]) });
		expect(result.advisories?.map((a) => a.blocking)).toEqual([blocking]);
	});

	it('keeps a high advisory that has no id or package', () => {
		const bare = advisory({ github_advisory_id: undefined, module_name: undefined });
		const result = readAudit({ status: 1, stdout: report([bare]) });
		expect(result.advisories).toMatchObject([{ id: 'unknown', package: 'unknown' }]);
	});

	it('puts every printed value on one line', () => {
		const odd = advisory({ patched_versions: '>=1.0.1\n::error::made up' });
		const result = readAudit({ status: 1, stdout: report([odd]) });
		expect(result.advisories?.[0].patched).toBe('>=1.0.1 ::error::made up');
	});

	it.each([
		['no output', { status: 1, stdout: '' }],
		['no output and exit 0', { status: 0, stdout: '' }],
		['output that is not JSON', { status: 1, stdout: 'ERR_PNPM_AUDIT_BAD_RESPONSE' }],
		['JSON cut short', { status: 1, stdout: report([advisory()]).slice(0, -5) }],
		['JSON null', { status: 0, stdout: 'null' }],
		['an error object', { status: 1, stdout: '{"error":{"code":"ERR_MADE_UP"}}' }],
		['an empty object', { status: 0, stdout: '{}' }],
		['no metadata', { status: 0, stdout: '{"advisories":{}}' }],
		['no advisories', { status: 0, stdout: '{"metadata":{"vulnerabilities":{"high":0}}}' }],
		[
			'a list of advisories',
			{ status: 0, stdout: report([]).replace('"advisories":{}', '"advisories":[]') }
		],
		[
			'an advisory that is not an object',
			{ status: 1, stdout: report([]).replace('"advisories":{}', '"advisories":{"1":"x"}') }
		],
		['a count that is missing', { status: 0, stdout: report([], { high: undefined }) }],
		['a count that is not a number', { status: 0, stdout: report([], { critical: '0' }) }],
		['exit 0 with advisories', { status: 0, stdout: report([advisory()]) }],
		['exit 1 with no advisories', { status: 1, stdout: report([]) }],
		['another exit code', { status: 2, stdout: report([advisory()]) }],
		['a signal', { status: null, signal: 'SIGTERM', stdout: report([]) }],
		['a failed start', { status: null, error: new Error('ENOENT'), stdout: null }],
		['a start error with exit 0', { status: 0, error: new Error('ENOBUFS'), stdout: report([]) }]
	])('is a failed check on %s', (_name, result) => {
		const audit = readAudit(result);
		expect(audit.advisories).toBeUndefined();
		expect(audit.problem).toEqual(expect.any(String));
	});

	// pnpm's own ignore settings drop an advisory from the list but not from the counts.
	it.each([
		['a high one, with none listed', [advisory({ severity: 'low' })], { high: 1 }],
		['a critical one, with none listed', [advisory({ severity: 'low' })], { critical: 1 }],
		['a critical one, with a high one listed', [advisory()], { critical: 1 }],
		['two high ones, with one listed', [advisory()], { high: 2 }]
	])('is a failed check when pnpm counts %s', (_name, advisories, counts) => {
		const audit = readAudit({ status: 1, stdout: report(advisories, counts) });
		expect(audit.advisories).toBeUndefined();
		expect(audit.problem).toMatch(/counts \d+ (high|critical) .* but lists \d+/);
	});
});

describe('checkExceptions', () => {
	it('accepts an empty list', () => {
		expect(checkExceptions({ exceptions: [] }, TODAY)).toEqual({ accepted: [], problems: [] });
	});

	it('accepts a complete exception', () => {
		const result = checkExceptions({ exceptions: [exception()] }, TODAY);
		expect(result).toEqual({ accepted: [exception()], problems: [] });
	});

	it.each([null, [], {}, { exceptions: {} }, { exceptions: null }])(
		'cannot read %j as a list of exceptions',
		(data) => {
			expect(() => checkExceptions(data, TODAY)).toThrow('"exceptions" list');
		}
	);

	it.each(['id', 'package', 'project', 'reason', 'expires'])(
		'refuses an exception with a missing, blank or non-string %s',
		(field) => {
			for (const value of [undefined, '', '  ', 7, null]) {
				const result = checkExceptions({ exceptions: [exception({ [field]: value })] }, TODAY);
				expect(result.accepted).toEqual([]);
				expect(result.problems).toEqual([expect.stringContaining(`exception 1: ${field} `)]);
			}
		}
	);

	it.each([
		['id', 'CVE-2026-0001'],
		['id', 'GHSA-2222-3333'],
		['id', `${ID} `],
		['package', ' made-up-package'],
		['project', 'design'],
		['project', 'App'],
		['expires', '2026-02-30'],
		['expires', '2026-13-01'],
		['expires', '2026-7-1'],
		['expires', '31/12/2026'],
		['expires', '2026-12-31T00:00:00Z']
	])('refuses %s %j', (field, value) => {
		const result = checkExceptions({ exceptions: [exception({ [field]: value })] }, TODAY);
		expect(result.accepted).toEqual([]);
		expect(result.problems).toEqual([expect.stringContaining(`exception 1: ${field} `)]);
	});

	it.each(['text', null, []])('refuses the entry %j', (entry) => {
		const result = checkExceptions({ exceptions: [entry] }, TODAY);
		expect(result).toEqual({ accepted: [], problems: ['exception 1: not an object'] });
	});

	it('refuses a field it does not know, such as a misspelled one', () => {
		const result = checkExceptions({ exceptions: [exception({ expiry: '2026-12-31' })] }, TODAY);
		expect(result.accepted).toEqual([]);
		expect(result.problems).toEqual([expect.stringContaining('unknown field expiry')]);
	});

	it('accepts an exception through its expiry date', () => {
		const result = checkExceptions({ exceptions: [exception({ expires: TODAY })] }, TODAY);
		expect(result.problems).toEqual([]);
	});

	it('refuses an exception the day after its expiry date', () => {
		const result = checkExceptions({ exceptions: [exception({ expires: '2026-06-14' })] }, TODAY);
		expect(result.accepted).toEqual([]);
		expect(result.problems).toEqual([expect.stringContaining('expired on 2026-06-14')]);
	});

	it('refuses a duplicate, whatever its reason and expiry date', () => {
		const again = exception({ reason: 'Another reason.', expires: '2027-01-31' });
		const result = checkExceptions({ exceptions: [exception(), again] }, TODAY);
		expect(result.accepted).toEqual([exception()]);
		expect(result.problems).toEqual([expect.stringContaining('exception 2: duplicate')]);
	});

	it('accepts the same advisory in another project', () => {
		const both = [exception(), exception({ project: 'site' })];
		expect(checkExceptions({ exceptions: both }, TODAY)).toEqual({ accepted: both, problems: [] });
	});
});

describe('applyExceptions', () => {
	const read = (...advisories: Advisory[]) =>
		readAudit({ status: advisories.length ? 1 : 0, stdout: report(advisories) }).advisories ?? [];

	it('leaves out what an exception covers, in every version range of the advisory', () => {
		const advisories = read(advisory(), advisory({ vulnerable_versions: '>=2.0.0 <2.0.1' }));
		expect(applyExceptions('app', advisories, [exception()])).toEqual({ findings: [], unused: [] });
	});

	it('leaves out advisories below high', () => {
		const advisories = read(advisory({ severity: 'moderate' }));
		expect(applyExceptions('app', advisories, [])).toEqual({ findings: [], unused: [] });
	});

	it.each([
		['id', { id: OTHER_ID }],
		['package', { package: 'another-package' }]
	])('keeps a finding when the exception has another %s, and calls it unused', (_name, other) => {
		const result = applyExceptions('app', read(advisory()), [exception(other)]);
		expect(result.findings).toMatchObject([{ id: ID }]);
		expect(result.unused).toEqual([exception(other)]);
	});

	it("neither applies nor judges another project's exception", () => {
		const result = applyExceptions('app', read(advisory()), [exception({ project: 'site' })]);
		expect(result.findings).toMatchObject([{ id: ID }]);
		expect(result.unused).toEqual([]);
	});
});

describe('the command', () => {
	const VERSIONS = { app: '12.0.1', site: '12.0.2' };
	let repo: string;

	// A made-up repository with the real script in it, and a stub pnpm that prints what each
	// project's audit.json holds and exits with its audit.status.
	beforeEach(async () => {
		repo = await mkdtemp(join(tmpdir(), 'audit-dependencies-'));
		for (const folder of ['app/scripts', 'site', '.github', 'bin']) {
			await mkdir(join(repo, folder), { recursive: true });
		}
		await copyFile(script, join(repo, 'app/scripts/audit-dependencies.mjs'));
		const stub = [
			'#!/bin/sh',
			'[ "$1 $2" = "audit --json" ] || exit 64',
			// Only the pnpm version tells the projects apart, wherever the audit runs pnpm.
			`case "$(cat package.json)" in *${VERSIONS.app}*) cd '${repo}/app';; *) cd '${repo}/site';; esac`,
			'cat audit.json',
			'echo "made-up pnpm message" >&2',
			'exit "$(cat audit.status)"'
		];
		await writeFile(join(repo, 'bin/pnpm'), `${stub.join('\n')}\n`);
		await chmod(join(repo, 'bin/pnpm'), 0o755);
		for (const project of ['app', 'site'] as const) {
			await writeFile(join(repo, project, 'pnpm-lock.yaml'), LOCK);
			const packageManager = `pnpm@${VERSIONS[project]}`;
			await writeFile(join(repo, project, 'package.json'), JSON.stringify({ packageManager }));
		}
		await except([]);
		await audited('app', []);
		await audited('site', []);
	});

	afterEach(() => rm(repo, { recursive: true, force: true }));

	const except = (exceptions: unknown[]) =>
		writeFile(join(repo, '.github/audit-exceptions.json'), JSON.stringify({ exceptions }));

	const pnpmPrints = async (project: string, stdout: string, status: number) => {
		await writeFile(join(repo, project, 'audit.json'), stdout);
		await writeFile(join(repo, project, 'audit.status'), String(status));
	};

	const audited = (project: string, advisories: Advisory[]) =>
		pnpmPrints(project, report(advisories), advisories.length ? 1 : 0);

	// Run from another folder: the script finds the projects from its own location.
	const run = (path = `${join(repo, 'bin')}${delimiter}${process.env.PATH}`) =>
		spawnSync(process.execPath, [join(repo, 'app/scripts/audit-dependencies.mjs')], {
			cwd: tmpdir(),
			encoding: 'utf8',
			env: { ...process.env, PATH: path }
		});

	it('exits 0 when both projects are clean', () => {
		const { status, stdout, stderr } = run();
		expect(stderr).toBe('');
		expect(stdout).toBe(
			'app: no high or critical vulnerability\nsite: no high or critical vulnerability\n'
		);
		expect(status).toBe(0);
	});

	it.each(['app', 'site'])('exits 1 and prints a finding in %s', async (project) => {
		await audited(project, [advisory()]);
		const { status, stderr } = run();
		expect(stderr).toBe(
			`${project}: made-up-package 1.0.0: high ${ID}, patched in >=1.0.1, https://github.com/advisories/${ID}\n`
		);
		expect(status).toBe(1);
	});

	it('exits 0 when an exception covers the finding, and says so', async () => {
		await audited('site', [advisory()]);
		await except([exception({ project: 'site', expires: '2999-12-31' })]);
		const { status, stdout } = run();
		expect(stdout).toContain(`site: made-up-package ${ID} is accepted until 2999-12-31`);
		expect(status).toBe(0);
	});

	it('exits 1 on an expired exception, and prints the finding again', async () => {
		await audited('app', [advisory()]);
		await except([exception({ expires: '2000-01-01' })]);
		const { status, stderr } = run();
		expect(stderr).toContain('expired on 2000-01-01');
		expect(stderr).toContain('app: made-up-package 1.0.0: high');
		expect(status).toBe(1);
	});

	it('exits 1 on an exception that matches no current advisory', async () => {
		await except([exception({ expires: '2999-12-31' })]);
		const { status, stderr } = run();
		expect(stderr).toBe(
			`app: the exception for made-up-package ${ID} matches no current advisory. Remove it.\n`
		);
		expect(status).toBe(1);
	});

	it('exits 3 when one project cannot be checked, and still audits the other', async () => {
		await pnpmPrints('app', '', 1);
		await audited('site', [advisory()]);
		const { status, stderr } = run();
		expect(stderr).toContain('app: could not check: ');
		expect(stderr).toContain('made-up pnpm message');
		expect(stderr).toContain('site: made-up-package 1.0.0');
		expect(status).toBe(3);
	});

	it('does not call an exception unused when its project could not be checked', async () => {
		await pnpmPrints('app', '', 1);
		await except([exception({ expires: '2999-12-31' })]);
		const { status, stderr } = run();
		expect(stderr).not.toContain('matches no current advisory');
		expect(status).toBe(3);
	});

	it('exits 3 when there is no pnpm', () => {
		const { status, stderr } = run(join(repo, 'site'));
		expect(stderr).toContain('app: could not check: ');
		expect(stderr).toContain('site: could not check: ');
		expect(status).toBe(3);
	});

	it.each([
		['missing', undefined],
		['not JSON', '{ "exceptions": [ }'],
		['not a list of exceptions', '{}']
	])('exits 3 when the exceptions file is %s', async (_name, content) => {
		const path = join(repo, '.github/audit-exceptions.json');
		if (content === undefined) await rm(path);
		else await writeFile(path, content);
		const { status, stderr } = run();
		expect(stderr).toContain('audit-exceptions.json');
		expect(status).toBe(3);
	});
});
