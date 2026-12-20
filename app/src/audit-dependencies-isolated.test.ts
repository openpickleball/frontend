import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import {
	chmod,
	copyFile,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Where the dependency audit (scripts/audit-dependencies.mjs, frontend#468) runs pnpm. In a
// project's own folder, settings such as `lockfileDir` or a .pnpmfile.cjs can make pnpm audit
// another lockfile than the one the script checked.

const script = resolve(import.meta.dirname, '../scripts/audit-dependencies.mjs');
const PROJECTS = ['app', 'site'] as const;
// Only the pnpm version tells the stub pnpm which project it audits.
const VERSIONS = { app: '12.0.1', site: '12.0.2' };

const lock = (name: string) => `lockfileVersion: '9.0'

packages:

  ${name}@1.0.0:
    resolution: {integrity: sha512-bWFkZSB1cA==}

snapshots:

  ${name}@1.0.0: {}
`;

const audit = (high: number) =>
	JSON.stringify({
		advisories: high ? { '1000': { module_name: 'made-up', severity: 'high' } } : {},
		metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high, critical: 0 } }
	});

let repo: string;

// A made-up repository with the real script. Its stub pnpm records the folder it runs in, and a
// copy of it, under seen/, then runs the given lines.
beforeEach(async () => {
	repo = realpathSync(await mkdtemp(join(tmpdir(), 'audit-dependencies-isolated-')));
	for (const folder of ['app/scripts', 'site', '.github', 'bin', 'seen']) {
		await mkdir(join(repo, folder), { recursive: true });
	}
	await copyFile(script, join(repo, 'app/scripts/audit-dependencies.mjs'));
	await writeFile(join(repo, '.github/audit-exceptions.json'), '{ "exceptions": [] }');
	for (const project of PROJECTS) {
		await writeFile(join(repo, project, 'pnpm-lock.yaml'), lock(`made-up-${project}`));
		await describePackage(project, {
			name: 'made-up',
			packageManager: `pnpm@${VERSIONS[project]}`,
			dependencies: { 'made-up': '1.0.0' },
			pnpm: { overrides: { 'made-up': '1.0.0' } }
		});
	}
	await pnpm(`echo '${audit(0)}'`);
});

afterEach(() => rm(repo, { recursive: true, force: true }));

const describePackage = (project: string, content: unknown) =>
	writeFile(join(repo, project, 'package.json'), JSON.stringify(content));

const pnpm = async (...lines: string[]) => {
	const stub = [
		'#!/bin/sh',
		`case "$(cat package.json)" in *${VERSIONS.app}*) project=app;; *) project=site;; esac`,
		`pwd -P > "${repo}/seen/$project.cwd"`,
		`mkdir "${repo}/seen/$project"`,
		`find . -maxdepth 1 -type f -exec cp {} "${repo}/seen/$project/" ';'`,
		...lines
	];
	await writeFile(join(repo, 'bin/pnpm'), `${stub.join('\n')}\n`);
	await chmod(join(repo, 'bin/pnpm'), 0o755);
};

const run = (env: Record<string, string> = {}) =>
	spawnSync(process.execPath, [join(repo, 'app/scripts/audit-dependencies.mjs')], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${join(repo, 'bin')}${delimiter}${process.env.PATH}`, ...env }
	});

const folderOf = async (project: string) =>
	(await readFile(join(repo, 'seen', `${project}.cwd`), 'utf8')).trim();

describe('the folder pnpm runs in', () => {
	it.each(PROJECTS)('is outside the repository for %s', async (project) => {
		expect(run().status).toBe(0);
		const folder = await folderOf(project);
		expect(`${folder}${sep}`.startsWith(`${repo}${sep}`)).toBe(false);
		expect(folder.startsWith(`${realpathSync(tmpdir())}${sep}`)).toBe(true);
	});

	it.each(PROJECTS)(
		'holds no setting of %s, only the pnpm version and the lockfile',
		async (project) => {
			for (const [name, content] of [
				['pnpm-workspace.yaml', 'lockfileDir: ./clean\n'],
				['.npmrc', 'registry=http://127.0.0.1:9/\n'],
				['.pnpmfile.cjs', 'module.exports = {};\n'],
				['pnpm-lock.main.yaml', lock('clean')]
			]) {
				await writeFile(join(repo, project, name), content);
			}
			expect(run().status).toBe(0);
			const seen = join(repo, 'seen', project);
			expect((await readdir(seen)).sort()).toEqual(['package.json', 'pnpm-lock.yaml']);
			expect(JSON.parse(await readFile(join(seen, 'package.json'), 'utf8'))).toEqual({
				private: true,
				packageManager: `pnpm@${VERSIONS[project]}`
			});
			expect(await readFile(join(seen, 'pnpm-lock.yaml'), 'utf8')).toBe(lock(`made-up-${project}`));
		}
	);

	it.each([
		['a pass', `echo '${audit(0)}'`, 0],
		['a finding', `echo '${audit(1)}'; exit 1`, 1],
		['a failed check', 'exit 1', 3]
	])('is gone after %s', async (_name, line, code) => {
		await pnpm(line);
		expect(run().status).toBe(code);
		for (const project of PROJECTS) expect(existsSync(await folderOf(project))).toBe(false);
	});

	it.each([
		['missing', 'missing'],
		['inside the repository', 'site']
	])('is not used, with exit 3, when the temporary folder is %s', async (_name, folder) => {
		const { status, stderr } = run({ TMPDIR: join(repo, folder) });
		expect(stderr).toContain('app: could not check: no temporary folder');
		expect(existsSync(join(repo, 'seen/app.cwd'))).toBe(false);
		expect(status).toBe(3);
	});
});

describe("a project's pnpm version", () => {
	it('may carry a hash', async () => {
		const packageManager = `pnpm@${VERSIONS.app}+sha512.0a1b2c`;
		await describePackage('app', { packageManager });
		expect(run().status).toBe(0);
		const seen = await readFile(join(repo, 'seen/app/package.json'), 'utf8');
		expect(JSON.parse(seen)).toEqual({ private: true, packageManager });
	});

	it.each([
		['no package.json', undefined],
		['a package.json that is not JSON', '{'],
		['a package.json that is null', 'null'],
		['no packageManager', '{}'],
		['a packageManager that is not text', '{"packageManager":12}'],
		['another package manager', '{"packageManager":"npm@12.0.1"}'],
		['no version', '{"packageManager":"pnpm"}'],
		['a tag', '{"packageManager":"pnpm@latest"}'],
		['part of a version', '{"packageManager":"pnpm@12"}'],
		['a range', '{"packageManager":"pnpm@^12.0.1"}'],
		['a file', '{"packageManager":"pnpm@file:../made-up"}'],
		['text after the version', '{"packageManager":"pnpm@12.0.1 made-up"}']
	])('exits 3 on %s, without running pnpm', async (_name, content) => {
		const path = join(repo, 'app/package.json');
		if (content === undefined) await rm(path);
		else await writeFile(path, content);
		const { status, stderr } = run();
		expect(stderr).toContain('app: could not check: package.json names no exact pnpm version');
		expect(existsSync(join(repo, 'seen/app.cwd'))).toBe(false);
		expect(status).toBe(3);
	});
});
