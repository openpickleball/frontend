import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Cases in which the dependency audit (scripts/audit-dependencies.mjs, frontend#468) once called a
// project clean without checking all of it. Every advisory here is made up.

const app = resolve(import.meta.dirname, '..');
const site = resolve(app, '../site');
const ID = 'GHSA-2222-3333-4444';
const INTEGRITY = 'integrity: sha512-bWFkZSB1cA==';
const REGISTRY = `{${INTEGRITY}}`;

/** A lockfile in pnpm's two documents, with one package of the given key and resolution. */
const lock = (key: string, resolution: string, version = '1.0.0') => `---
lockfileVersion: '9.0'

importers:

  .:
    configDependencies: {}

packages:

  '@made-up/pnpm@12.0.0':
    resolution: ${REGISTRY}
    cpu: [x64]

snapshots:

  '@made-up/pnpm@12.0.0': {}

---
lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      made-up-package:
        specifier: ${version}
        version: ${version}

packages:

  ${key}:
    resolution: ${resolution}
    engines: {node: '>=18'}

snapshots:

  ${key}: {}
`;

const clean = lock('made-up-package@1.0.0', REGISTRY);

const audit = (high: number) =>
	JSON.stringify({
		advisories: high
			? {
					'1000': {
						findings: [{ version: '1.0.0' }],
						module_name: 'made-up-package',
						patched_versions: '>=1.0.1',
						severity: 'high',
						github_advisory_id: ID,
						url: `https://github.com/advisories/${ID}`
					}
				}
			: {},
		metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high, critical: 0 } }
	});

let repo: string;

beforeEach(async () => {
	repo = await mkdtemp(join(tmpdir(), 'audit-dependencies-review-'));
	for (const folder of ['app/scripts', 'site', '.github', 'bin']) {
		await mkdir(join(repo, folder), { recursive: true });
	}
	await copyFile(
		join(app, 'scripts/audit-dependencies.mjs'),
		join(repo, 'app/scripts/audit-dependencies.mjs')
	);
	await writeFile(join(repo, 'clean.json'), audit(0));
	await writeFile(join(repo, 'found.json'), audit(1));
	await writeFile(join(repo, '.github/audit-exceptions.json'), '{ "exceptions": [] }');
	for (const project of ['app', 'site']) {
		await writeFile(join(repo, project, 'pnpm-lock.yaml'), clean);
		await writeFile(join(repo, project, 'package.json'), '{ "packageManager": "pnpm@12.18.0" }');
	}
	await pnpm(`cat ${join(repo, 'clean.json')}`);
});

afterEach(() => rm(repo, { recursive: true, force: true }));

/** Puts a stub pnpm on the PATH. It runs in a folder the audit chooses. */
const pnpm = async (...lines: string[]) => {
	await writeFile(join(repo, 'bin/pnpm'), `#!/bin/sh\n${lines.join('\n')}\n`);
	await chmod(join(repo, 'bin/pnpm'), 0o755);
};

const run = () =>
	spawnSync(process.execPath, [join(repo, 'app/scripts/audit-dependencies.mjs')], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${join(repo, 'bin')}${delimiter}${process.env.PATH}` }
	});

/** A stub that finds the advisory only when it is given an argument, as pnpm does. */
const findsOnlyWith = (argument: string) =>
	pnpm(
		`case " $* " in *" ${argument} "*) cat ${join(repo, 'found.json')}; exit 1;; esac`,
		`cat ${join(repo, 'clean.json')}`
	);

describe('what pnpm is asked', () => {
	it('includes optional dependencies, which "optional: false" in a project leaves out', async () => {
		await findsOnlyWith('--optional');
		const { status, stderr } = run();
		expect(stderr).toContain(`app: made-up-package 1.0.0: high ${ID}`);
		expect(status).toBe(1);
	});

	it('names the npm registry, so a project setting cannot choose who answers', async () => {
		await findsOnlyWith('--registry=https://registry.npmjs.org/');
		const { status, stderr } = run();
		expect(stderr).toContain(`app: made-up-package 1.0.0: high ${ID}`);
		expect(status).toBe(1);
	});
});

describe('where each locked package comes from', () => {
	const GITHUB = 'https://codeload.github.com/made-up/made-up-package/tar.gz/aeb3e27d';
	const TARBALL = 'https://packages.example/made-up-package-1.0.0.tgz';
	const npm = 'https://registry.npmjs.org/made-up-package/-';

	it('accepts both real lockfiles', async () => {
		await copyFile(join(app, 'pnpm-lock.yaml'), join(repo, 'app/pnpm-lock.yaml'));
		await copyFile(join(site, 'pnpm-lock.yaml'), join(repo, 'site/pnpm-lock.yaml'));
		const { status, stderr } = run();
		expect(stderr).toBe('');
		expect(status).toBe(0);
	});

	it.each([
		['a scoped package', "'@made-up/package@1.0.0-rc.1'", REGISTRY],
		[
			"the registry's own tarball",
			'made-up-package@1.0.0',
			`{${INTEGRITY}, tarball: ${npm}/made-up-package-1.0.0.tgz}`
		],
		[
			"a scoped package's own tarball",
			"'@made-up/package@1.0.0'",
			`{${INTEGRITY}, tarball: https://registry.npmjs.org/@made-up/package/-/package-1.0.0.tgz}`
		]
	])('accepts %s', async (_name, key, resolution) => {
		await writeFile(join(repo, 'site/pnpm-lock.yaml'), lock(key, resolution));
		const { status, stderr } = run();
		expect(stderr).toBe('');
		expect(status).toBe(0);
	});

	it.each([
		[
			'a git host',
			`made-up-package@${GITHUB}`,
			`{gitHosted: true, ${INTEGRITY}, tarball: ${GITHUB}}`
		],
		[
			'a git repository',
			'made-up-package@git+https://git.example/made-up.git#aeb3e27d',
			'{commit: aeb3e27d, repo: https://git.example/made-up.git, type: git}'
		],
		['a remote tarball', `made-up-package@${TARBALL}`, `{${INTEGRITY}, tarball: ${TARBALL}}`],
		[
			'a remote tarball under a plain version',
			'made-up-package@1.0.0',
			`{${INTEGRITY}, tarball: ${TARBALL}}`
		],
		[
			"another package's tarball",
			'made-up-package@1.0.0',
			`{${INTEGRITY}, tarball: https://registry.npmjs.org/other/-/other-1.0.0.tgz}`
		],
		[
			'a host that only starts like the registry',
			'made-up-package@1.0.0',
			`{${INTEGRITY}, tarball: https://registry.npmjs.org.example/made-up-package/-/made-up-package-1.0.0.tgz}`
		],
		[
			'a local folder',
			'made-up-package@file:../made-up',
			'{directory: ../made-up, type: directory}'
		],
		[
			'a local tarball',
			'made-up-package@file:../made-up.tgz',
			`{${INTEGRITY}, tarball: file:../made-up.tgz}`
		],
		['a key that is not a version', 'made-up-package@file:../made-up', REGISTRY],
		['an unknown kind', 'made-up-package@1.0.0', `{${INTEGRITY}, type: made-up}`],
		['no integrity', 'made-up-package@1.0.0', '{}']
	])('exits 1 on %s', async (_name, key, resolution) => {
		await writeFile(join(repo, 'site/pnpm-lock.yaml'), lock(key, resolution));
		const { status, stdout, stderr } = run();
		expect(stderr).toContain(`site: ${key} does not come from the npm registry`);
		expect(stdout).not.toContain('site: no high');
		expect(status).toBe(1);
	});

	it('exits 1 on a linked local folder, which the lockfile lists under no package', async () => {
		await writeFile(
			join(repo, 'app/pnpm-lock.yaml'),
			lock('another-package@1.0.0', REGISTRY, 'link:../made-up')
		);
		const { status, stderr } = run();
		expect(stderr).toContain('app: link:../made-up does not come from the npm registry');
		expect(status).toBe(1);
	});

	it.each([
		['empty', ''],
		['of another version', clean.replaceAll("'9.0'", "'10.0'")],
		['without packages', clean.replaceAll('packages:', 'made:')],
		['with a package that has no resolution', clean.replace(/ {4}resolution: .*\n/, '')],
		[
			'with a resolution over several lines',
			clean.replace(`resolution: ${REGISTRY}`, `resolution:\n      ${INTEGRITY}`)
		],
		['with packages on one line', clean.replace('packages:\n', 'packages: {made-up@1.0.0: {}}\n')],
		['with a quoted section', clean.replace('packages:\n', '"packages":\n')],
		['with a key in another form', clean.replace('  made-up-package@1.0.0:\n', '  ? made-up\n')],
		['with another line break', clean.replace('cpu: [x64]', 'cpu: [x64]\r    made: up')]
	])('exits 3 on a lockfile %s', async (_name, text) => {
		expect(text).not.toBe(clean);
		await writeFile(join(repo, 'app/pnpm-lock.yaml'), text);
		const { status, stdout, stderr } = run();
		expect(stderr).toContain('app: could not check: pnpm-lock.yaml');
		expect(stdout).not.toContain('app: no high');
		expect(status).toBe(3);
	});

	it('exits 3 on a missing lockfile', async () => {
		await rm(join(repo, 'app/pnpm-lock.yaml'));
		const { status, stderr } = run();
		expect(stderr).toContain('app: could not check: could not read pnpm-lock.yaml');
		expect(status).toBe(3);
	});
});

describe('what reaches the job log', () => {
	const COMMAND = '::error::made up';

	const commands = (output: string) =>
		output.split(/[\r\n\u0085\u2028\u2029]/).filter((text) => text.trim().startsWith('::'));

	const except = (overrides: Record<string, string>) =>
		writeFile(
			join(repo, '.github/audit-exceptions.json'),
			JSON.stringify({
				exceptions: [
					{
						id: ID,
						package: 'made-up-package',
						project: 'app',
						reason: 'Made up.',
						expires: '2999-12-31',
						...overrides
					}
				]
			})
		);

	it('keeps an unused exception on one line', async () => {
		await except({ package: `made\n${COMMAND}` });
		const { status, stderr } = run();
		expect(stderr).toContain(`${COMMAND} ${ID} matches no current advisory`);
		expect(commands(stderr)).toEqual([]);
		expect(status).toBe(1);
	});

	// An accepted exception's package equals the advisory's, which is already on one line.
	it('keeps the reason of an accepted exception on one line', async () => {
		await pnpm(`cat ${join(repo, 'found.json')}; exit 1`);
		await except({ reason: `Made\r${COMMAND}` });
		const { status, stdout } = run();
		expect(stdout).toContain(`is accepted until 2999-12-31: Made ${COMMAND}`);
		expect(commands(stdout)).toEqual([]);
		expect(status).toBe(1);
	});

	it("keeps pnpm's own message on one line", async () => {
		await pnpm(`printf 'made up\\n${COMMAND}\\r${COMMAND}\\n' >&2`, 'exit 1');
		const { status, stderr } = run();
		expect(stderr).toContain(COMMAND);
		expect(commands(stderr)).toEqual([]);
		expect(status).toBe(3);
	});
});
