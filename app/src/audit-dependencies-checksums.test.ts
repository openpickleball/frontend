import { spawnSync } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The checksums pnpm writes at the top of a lockfile when a project uses `packageExtensions` or a
// .pnpmfile.cjs. The dependency audit (scripts/audit-dependencies.mjs, frontend#468) once refused
// them as an unknown form.

const script = resolve(import.meta.dirname, '../scripts/audit-dependencies.mjs');
const SHA256 = `sha256-${'A1b+/'.repeat(8)}xyz=`;

/** A lockfile with the given lines where pnpm writes the checksums. */
const lock = (...lines: string[]) => `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

${lines.join('\n\n')}

packages:

  made-up-package@1.0.0:
    resolution: {integrity: sha512-bWFkZSB1cA==}

snapshots:

  made-up-package@1.0.0: {}
`;

let repo: string;

// A made-up repository with the real script, and a stub pnpm that finds nothing.
beforeEach(async () => {
	repo = await mkdtemp(join(tmpdir(), 'audit-dependencies-checksums-'));
	for (const folder of ['app/scripts', 'site', '.github', 'bin']) {
		await mkdir(join(repo, folder), { recursive: true });
	}
	await copyFile(script, join(repo, 'app/scripts/audit-dependencies.mjs'));
	await writeFile(join(repo, '.github/audit-exceptions.json'), '{ "exceptions": [] }');
	await writeFile(join(repo, 'site/pnpm-lock.yaml'), lock());
	for (const project of ['app', 'site']) {
		await writeFile(join(repo, project, 'package.json'), '{ "packageManager": "pnpm@12.18.0" }');
	}
	const vulnerabilities = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 };
	const clean = JSON.stringify({ advisories: {}, metadata: { vulnerabilities } });
	await writeFile(join(repo, 'bin/pnpm'), `#!/bin/sh\necho '${clean}'\n`);
	await chmod(join(repo, 'bin/pnpm'), 0o755);
});

afterEach(() => rm(repo, { recursive: true, force: true }));

const run = async (text: string) => {
	await writeFile(join(repo, 'app/pnpm-lock.yaml'), text);
	return spawnSync(process.execPath, [join(repo, 'app/scripts/audit-dependencies.mjs')], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${join(repo, 'bin')}${delimiter}${process.env.PATH}` }
	});
};

describe("a lockfile's checksums", () => {
	it.each([
		['packageExtensionsChecksum', [`packageExtensionsChecksum: ${SHA256}`]],
		['pnpmfileChecksum', [`pnpmfileChecksum: ${SHA256}`]],
		['both', [`packageExtensionsChecksum: ${SHA256}`, `pnpmfileChecksum: ${SHA256}`]]
	])('accepts %s', async (_name, lines) => {
		const { status, stderr } = await run(lock(...lines));
		expect(stderr).toBe('');
		expect(status).toBe(0);
	});

	it.each([
		['an unknown key', `madeUpChecksum: ${SHA256}`],
		['a key that only ends like a known one', `xpnpmfileChecksum: ${SHA256}`],
		['another hash', `pnpmfileChecksum: ${SHA256.replace('sha256', 'sha512')}`],
		['a hash with no algorithm', `pnpmfileChecksum: ${SHA256.replace('sha256-', '')}`],
		['an empty hash', 'pnpmfileChecksum: sha256-'],
		['a hash cut short', `pnpmfileChecksum: ${SHA256.slice(0, -10)}`],
		['a quoted hash', `pnpmfileChecksum: '${SHA256}'`],
		['text after the hash', `packageExtensionsChecksum: ${SHA256} made-up`],
		['a mapping', `packageExtensionsChecksum: {made: ${SHA256}}`]
	])('exits 3 on %s', async (_name, text) => {
		const { status, stderr } = await run(lock(text));
		expect(stderr).toContain('app: could not check: pnpm-lock.yaml line 6 has a form');
		expect(status).toBe(3);
	});

	it('exits 3 on a checksum among the packages', async () => {
		const text = lock().replace('packages:\n', `packages:\n\n  pnpmfileChecksum: ${SHA256}\n`);
		const { status, stderr } = await run(text);
		expect(stderr).toContain('app: could not check: pnpm-lock.yaml line 10 has a form');
		expect(status).toBe(3);
	});
});
