import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// What the dependency audit (scripts/audit-dependencies.mjs, frontend#468) does when it cannot
// write or remove the temporary folder it runs pnpm in. Both failures are real ones here: a limit
// on the size of a file, and a folder without write permission.

const script = resolve(import.meta.dirname, '../scripts/audit-dependencies.mjs');
const PROJECTS = ['app', 'site'] as const;
// Only the pnpm version tells the stub pnpm which project it audits.
const VERSIONS = { app: '12.0.1', site: '12.0.2' };

/** A lockfile with this many made-up packages, each about 80 bytes. */
const lock = (packages: number) => `lockfileVersion: '9.0'

packages:

${Array.from(
	{ length: packages },
	(_, index) => `  made-up-${index}@1.0.0:\n    resolution: {integrity: sha512-bWFkZSB1cA==}\n`
).join('\n')}`;

const SMALL = lock(1);
// Larger than the limit of 8 blocks, which is 4 or 8 KB depending on the shell.
const LARGE = lock(500);

const audit = (high: number) =>
	JSON.stringify({
		advisories: high ? { '1000': { module_name: 'made-up', severity: 'high' } } : {},
		metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high, critical: 0 } }
	});

let repo: string;

beforeEach(async () => {
	repo = await mkdtemp(join(tmpdir(), 'audit-dependencies-folder-'));
	for (const folder of ['app/scripts', 'site', '.github', 'bin', 'seen']) {
		await mkdir(join(repo, folder), { recursive: true });
	}
	await copyFile(script, join(repo, 'app/scripts/audit-dependencies.mjs'));
	await writeFile(join(repo, '.github/audit-exceptions.json'), '{ "exceptions": [] }');
	for (const project of PROJECTS) {
		const packageManager = `pnpm@${VERSIONS[project]}`;
		await writeFile(join(repo, project, 'package.json'), JSON.stringify({ packageManager }));
		await writeFile(join(repo, project, 'pnpm-lock.yaml'), SMALL);
	}
	await pnpm(`echo '${audit(0)}'`);
});

afterEach(async () => {
	for (const project of PROJECTS) {
		const folder = await folderOf(project);
		if (!folder || !existsSync(folder)) continue;
		await chmod(folder, 0o700);
		await rm(folder, { recursive: true, force: true });
	}
	await rm(repo, { recursive: true, force: true });
});

/** A stub pnpm that records the folder it runs in, then runs the given lines. */
const pnpm = async (...lines: string[]) => {
	const stub = [
		'#!/bin/sh',
		`case "$(cat package.json)" in *${VERSIONS.app}*) project=app;; *) project=site;; esac`,
		`pwd -P > "${repo}/seen/$project"`,
		...lines
	];
	await writeFile(join(repo, 'bin/pnpm'), `${stub.join('\n')}\n`);
	await chmod(join(repo, 'bin/pnpm'), 0o755);
};

/** The folder pnpm ran in for a project, or nothing when pnpm did not run. */
const folderOf = async (project: string) => {
	const path = join(repo, 'seen', project);
	return existsSync(path) ? (await readFile(path, 'utf8')).trim() : '';
};

const run = (before = ':') => {
	const path = join(repo, 'app/scripts/audit-dependencies.mjs');
	return spawnSync('/bin/sh', ['-c', `${before}; exec "$0" "$1"`, process.execPath, path], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${join(repo, 'bin')}${delimiter}${process.env.PATH}` }
	});
};

const lines = (text: string) => text.split('\n').filter(Boolean);

describe('a temporary folder that cannot be written', () => {
	const LIMIT = 'ulimit -f 8';

	it('exits 3 with one line for each project', async () => {
		for (const project of PROJECTS) await writeFile(join(repo, project, 'pnpm-lock.yaml'), LARGE);
		const { status, stdout, stderr } = run(LIMIT);
		expect(lines(stderr)).toEqual([
			expect.stringMatching(/^app: could not check: could not write .*EFBIG/),
			expect.stringMatching(/^site: could not check: could not write .*EFBIG/)
		]);
		expect(stdout).toBe('');
		expect(status).toBe(3);
	});

	it('still audits the other project', async () => {
		await writeFile(join(repo, 'app/pnpm-lock.yaml'), LARGE);
		const { status, stdout, stderr } = run(LIMIT);
		expect(lines(stderr)).toEqual([
			expect.stringMatching(/^app: could not check: could not write/)
		]);
		expect(stdout).toBe('site: no high or critical vulnerability\n');
		expect(status).toBe(3);
	});
});

// Root may remove a folder whatever its permissions, so the cleanup cannot fail for it.
describe.skipIf(process.getuid?.() === 0)('a temporary folder that cannot be removed', () => {
	const LOCKED = 'chmod 500 .';

	const left = async (project: string) =>
		`${project}: could not remove the temporary folder ${await folderOf(project)} `;

	it.each([
		['a clean audit', `echo '${audit(0)}'`, 0],
		['a finding', `echo '${audit(1)}'; exit 1`, 1],
		['a failed check', 'exit 1', 3]
	])('does not change the result of %s, and is reported', async (_name, result, code) => {
		await pnpm(LOCKED, result);
		const { status, stdout, stderr } = run();
		for (const project of PROJECTS) {
			expect(lines(stderr)).toContainEqual(expect.stringContaining(await left(project)));
			const clean = `${project}: no high or critical vulnerability`;
			if (code === 0) expect(lines(stdout)).toContain(clean);
			if (code === 1) expect(stderr).toContain(`${project}: made-up unknown: high`);
			if (code === 3) expect(stderr).toContain(`${project}: could not check: pnpm audit exited 1`);
		}
		expect(lines(stderr)).toHaveLength(code === 0 ? 2 : 4);
		expect(status).toBe(code);
	});
});
