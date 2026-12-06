import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deploymentStatus } from '../scripts/deploy-app.mjs';

// The fetch in the same-app-tree rule of scripts/deploy-app.mjs (frontend#450): a built commit
// the clone lacks is fetched from origin, and a fetch that never answers ends in time as "not
// comparable". Runs on git repositories made here, with made-up files and no network.

const ID = 'abababab-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

let root: string;
let origin: string;
let clone: string;
let base: string; // app/ with "one", in the clone
let docs: string; // base plus a change outside app/, made on origin after the clone

const git = (repo: string, ...args: string[]) =>
	execFileSync(
		'git',
		['-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
		{ encoding: 'utf8' }
	).trim();

const commit = async (repo: string, path: string, text: string) => {
	await mkdir(join(repo, path, '..'), { recursive: true });
	await writeFile(join(repo, path), text);
	git(repo, 'add', '-A');
	git(repo, 'commit', '--quiet', '--no-gpg-sign', '-m', `change ${path}`);
	return git(repo, 'rev-parse', 'HEAD');
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'deploy-app-fetch-'));
	origin = join(root, 'origin');
	clone = join(root, 'clone');
	await mkdir(origin);
	git(origin, 'init', '--quiet');
	base = await commit(origin, 'app/page.txt', 'one');
	execFileSync('git', ['clone', '--quiet', `file://${origin}`, clone]);
	docs = await commit(origin, 'docs/notes.txt', 'notes');
});

afterAll(async () => {
	await rm(root, { recursive: true, force: true });
});

const built = (hash: string) => [
	{ id: ID, phase: 'ACTIVE', static_sites: [{ name: 'app', source_commit_hash: hash }] }
];

describe('the same-app-tree rule, fetching', () => {
	it('fetches a built commit the clone lacks, and passes it with a warning', () => {
		expect(() => git(clone, 'cat-file', '-e', `${docs}^{commit}`)).toThrow();
		const status = deploymentStatus(built(docs), base, clone);
		expect(status.outcome).toBe('live');
		expect(status.warning).toContain(`The build is commit ${docs}`);
	});

	it('ends a fetch that never answers in time, as the wrong commit', async () => {
		const stalled = join(root, 'stalled');
		execFileSync('git', ['clone', '--quiet', `file://${origin}`, stalled]);
		const missing = await commit(origin, 'docs/more.txt', 'more');
		// An ssh "remote" that never answers.
		const hang = join(root, 'hang.sh');
		await writeFile(hang, '#!/bin/sh\nexec sleep 20\n');
		await chmod(hang, 0o755);
		git(stalled, 'remote', 'set-url', 'origin', 'ssh://example.invalid/never');
		git(stalled, 'config', 'core.sshCommand', hang);

		const started = Date.now();
		const status = deploymentStatus(built(missing), base, stalled, { fetch: 500, git: 2000 });
		expect(status.outcome).toBe('wrong-commit');
		expect(Date.now() - started).toBeLessThan(5000);
	}, 15_000);
});
