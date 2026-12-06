import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deploymentStatus } from '../scripts/deploy-app.mjs';

// The same-app-tree rule of scripts/deploy-app.mjs (frontend#450): an ACTIVE deployment that
// built another commit is live when that commit's app/ files are the tagged commit's. Runs on a
// git repository made here, with made-up files and no network.

const script = resolve(import.meta.dirname, '../scripts/deploy-app.mjs');
const ID = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

let repo: string;
let base: string; // app/ with "one"
let docs: string; // base plus a change outside app/: the same app/ tree
let changed: string; // app/ with "two"

const git = (...args: string[]) =>
	execFileSync(
		'git',
		['-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
		{ encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', HOME: repo } }
	).trim();

const commit = async (path: string, text: string) => {
	await mkdir(join(repo, path, '..'), { recursive: true });
	await writeFile(join(repo, path), text);
	git('add', '-A');
	git('commit', '--quiet', '--no-gpg-sign', '-m', `change ${path}`);
	return git('rev-parse', 'HEAD');
};

beforeAll(async () => {
	repo = await mkdtemp(join(tmpdir(), 'deploy-app-tree-'));
	git('init', '--quiet');
	base = await commit('app/page.txt', 'one');
	docs = await commit('docs/notes.txt', 'notes');
	changed = await commit('app/page.txt', 'two');
});

afterAll(async () => {
	await rm(repo, { recursive: true, force: true });
});

const built = (hash: string) => [
	{ id: ID, phase: 'ACTIVE', static_sites: [{ name: 'app', source_commit_hash: hash }] }
];

describe('deploymentStatus with a repository', () => {
	it('is live with a warning when the built commit has the same app/ files', () => {
		const status = deploymentStatus(built(base), docs, repo);
		expect(status.outcome).toBe('live');
		expect(status.builtCommit).toBe(base);
		expect(status.warning).toBe(
			`The build is commit ${base}, whose app/ files are the same as the tag's (${docs}).`
		);
	});

	it('is the wrong commit when the app/ files differ', () => {
		const status = deploymentStatus(built(base), changed, repo);
		expect(status.outcome).toBe('wrong-commit');
		expect(status.warning).toBeUndefined();
	});

	it('is the wrong commit when the built commit is unknown', () => {
		expect(deploymentStatus(built('9'.repeat(40)), docs, repo).outcome).toBe('wrong-commit');
	});

	it('is the wrong commit without a repository', () => {
		expect(deploymentStatus(built(base), docs).outcome).toBe('wrong-commit');
	});

	it('is still live with the tagged commit and no warning', () => {
		const status = deploymentStatus(built(docs), docs, repo);
		expect(status.outcome).toBe('live');
		expect(status.warning).toBeUndefined();
	});

	// Each of these names a commit git would resolve to the same app/ tree, so only the hex
	// check keeps them from passing.
	it('never passes a built commit that is not 40 lowercase hex to git', () => {
		expect(deploymentStatus(built(base.slice(0, 12)), docs, repo).outcome).toBe('wrong-commit');
		expect(deploymentStatus(built(base.toUpperCase()), docs, repo).outcome).toBe('wrong-commit');
		expect(deploymentStatus(built(`${base}^{commit}`), docs, repo).outcome).toBe('wrong-commit');
	});

	it('never passes a tagged commit that is not 40 lowercase hex to git', () => {
		expect(deploymentStatus(built(base), 'HEAD~1', repo).outcome).toBe('wrong-commit');
		expect(deploymentStatus(built(base), docs.slice(0, 12), repo).outcome).toBe('wrong-commit');
	});
});

describe('status --repo on the command line', () => {
	it('exits 0, prints the status line, and warns on stderr', async () => {
		const file = join(repo, '..', `deploy-app-tree-${process.pid}.json`);
		await writeFile(file, JSON.stringify(built(base)));
		try {
			const result = spawnSync(
				process.execPath,
				[script, 'status', file, '--commit', docs, '--repo', repo],
				{ encoding: 'utf8' }
			);
			expect(result.status).toBe(0);
			expect(result.stdout).toBe(`${ID} ACTIVE ${base}\n`);
			expect(result.stderr).toContain(`The build is commit ${base}`);
		} finally {
			await rm(file, { force: true });
		}
	});

	it('exits 1 when the app/ files differ', async () => {
		const file = join(repo, '..', `deploy-app-tree-${process.pid}-2.json`);
		await writeFile(file, JSON.stringify(built(base)));
		try {
			const result = spawnSync(
				process.execPath,
				[script, 'status', file, '--commit', changed, '--repo', repo],
				{ encoding: 'utf8' }
			);
			expect(result.status).toBe(1);
			expect(result.stderr).toBe('');
		} finally {
			await rm(file, { force: true });
		}
	});
});
