import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import {
	chmod,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	stat,
	symlink,
	writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The backend .env step of `pnpm dev:stack` (scripts/dev-stack-env.sh, frontend#326).
// A stub `uv` stands in for the backend's `uv run python -c ...`, so no real uv is needed.

const script = resolve(import.meta.dirname, '../scripts/dev-stack-env.sh');

// A made-up Fernet key: urlsafe base64 of 32 bytes.
const KEY = 'bWFkZS11cC1rZXktZm9yLWRldi1zdGFjay10ZXN0cyE=';
const GENERATE = 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())';

const EXAMPLE = [
	'# Made-up settings for tests',
	'SECRET_KEY=change-me',
	'FIELD_ENCRYPTION_KEYS=',
	'FRONTEND_URL=http://localhost:8081',
	''
].join('\n');

let root: string;
let backend: string;
let bin: string;
let uvLog: string;

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'dev-stack-env-'));
	backend = join(root, 'backend');
	bin = join(root, 'bin');
	uvLog = join(root, 'uv.log');
	await mkdir(backend);
	await mkdir(bin);
	await writeFile(join(backend, '.env.example'), EXAMPLE);
	await stubUv(`printf '%s\\n' '${KEY}'`);
});

afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});

/** Puts a `uv` first on PATH that logs its cwd and arguments, then runs `body`. */
async function stubUv(body: string) {
	const uv = join(bin, 'uv');
	await writeFile(uv, `#!/usr/bin/env bash\n{ pwd; printf '%s\\n' "$@"; } >>'${uvLog}'\n${body}\n`);
	await chmod(uv, 0o755);
}

function run() {
	const result = spawnSync('bash', [script, backend], {
		encoding: 'utf8',
		env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const envPath = () => join(backend, '.env');
const readEnv = () => readFile(envPath(), 'utf8');

describe('dev-stack-env.sh with no backend .env', () => {
	it('creates .env from .env.example with FRONTEND_URL and a generated key', async () => {
		const { status } = run();
		expect(status).toBe(0);
		expect(await readEnv()).toBe(
			[
				'# Made-up settings for tests',
				'SECRET_KEY=change-me',
				`FIELD_ENCRYPTION_KEYS=${KEY}`,
				'FRONTEND_URL=http://localhost:5173',
				''
			].join('\n')
		);
	});

	it('generates the key with uv run in the backend checkout', async () => {
		run();
		const log = (await readFile(uvLog, 'utf8')).split('\n');
		expect(log[0]).toBe(realpathSync(backend));
		expect(log).toContain('run');
		expect(log).toContain('python');
		expect(log).toContain('-c');
		expect(log).toContain(GENERATE);
	});

	it('adds the key line when .env.example has none', async () => {
		await writeFile(
			join(backend, '.env.example'),
			'SECRET_KEY=change-me\nFRONTEND_URL=http://localhost:8081\n'
		);
		expect(run().status).toBe(0);
		const lines = (await readEnv()).split('\n');
		expect(lines).toContain(`FIELD_ENCRYPTION_KEYS=${KEY}`);
		expect(lines).toContain('FRONTEND_URL=http://localhost:5173');
		expect(lines.filter((line) => line.startsWith('FIELD_ENCRYPTION_KEYS='))).toHaveLength(1);
	});

	it('never prints the key and leaves .env.example unchanged', async () => {
		const { output } = run();
		expect(output).not.toContain(KEY);
		expect(await readFile(join(backend, '.env.example'), 'utf8')).toBe(EXAMPLE);
	});

	it('makes .env readable by its owner only', async () => {
		run();
		expect((await stat(envPath())).mode & 0o777).toBe(0o600);
	});

	it.each([
		['uv fails', 'echo "made-up uv error" >&2; exit 1'],
		['uv prints junk', "printf '%s\\n' 'not-a-key'"],
		['uv prints a key that is too short', "printf '%s\\n' 'bWFkZS11cC1rZXk='"],
		['uv prints nothing', 'true']
	])('stops and leaves no .env behind when %s', async (_name, body) => {
		await stubUv(body);
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).toMatch(/FIELD_ENCRYPTION_KEYS/);
		expect(existsSync(envPath())).toBe(false);
		expect(await readdir(backend)).toEqual(['.env.example']);
		expect(await readFile(join(backend, '.env.example'), 'utf8')).toBe(EXAMPLE);
	});

	it('does not echo what a broken uv printed', async () => {
		await stubUv("printf '%s\\n' 'made-up-junk-output'");
		expect(run().output).not.toContain('made-up-junk-output');
	});
});

describe('dev-stack-env.sh with an existing backend .env', () => {
	const existing = (key: string, url = 'http://localhost:5173') =>
		`SECRET_KEY=change-me\n${key}\nFRONTEND_URL=${url}\n`;

	it.each([
		['missing', ''],
		['empty', 'FIELD_ENCRYPTION_KEYS='],
		['double quotes', 'FIELD_ENCRYPTION_KEYS=""'],
		['single quotes', "FIELD_ENCRYPTION_KEYS=''"]
	])('prints the generate command and changes nothing when the key is %s', async (_name, line) => {
		const before = existing(line);
		await writeFile(envPath(), before);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).toContain('FIELD_ENCRYPTION_KEYS');
		expect(output).toContain(GENERATE);
		expect(await readEnv()).toBe(before);
		expect(existsSync(uvLog)).toBe(false);
	});

	it('changes nothing and prints no key note when a key is set', async () => {
		const before = existing(`FIELD_ENCRYPTION_KEYS=${KEY}`);
		await writeFile(envPath(), before);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).not.toContain('FIELD_ENCRYPTION_KEYS');
		expect(output).not.toContain(KEY);
		expect(await readEnv()).toBe(before);
		expect(existsSync(uvLog)).toBe(false);
	});

	it('notes a FRONTEND_URL that is not the app', async () => {
		const before = existing(`FIELD_ENCRYPTION_KEYS=${KEY}`, 'http://localhost:8081');
		await writeFile(envPath(), before);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).toContain('FRONTEND_URL in the backend .env is not http://localhost:5173');
		expect(await readEnv()).toBe(before);
	});

	it('prints no FRONTEND_URL note when it points at the app', async () => {
		await writeFile(envPath(), existing(`FIELD_ENCRYPTION_KEYS=${KEY}`));
		expect(run().output).not.toContain('FRONTEND_URL');
	});

	it('notes a WEBAUTHN_RP_ID that is not localhost, so passkeys fail (frontend#440)', async () => {
		const before = existing(`FIELD_ENCRYPTION_KEYS=${KEY}`);
		await writeFile(envPath(), before);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).toContain('WEBAUTHN_RP_ID in the backend .env is not localhost');
		expect(await readEnv()).toBe(before);
	});

	it('says passkeys fail too when FRONTEND_URL is not the app (review C14)', async () => {
		await writeFile(
			envPath(),
			existing(`FIELD_ENCRYPTION_KEYS=${KEY}\nWEBAUTHN_RP_ID=localhost`, 'http://localhost:8081')
		);
		const line = run()
			.output.split('\n')
			.find((l) => l.includes('FRONTEND_URL'));
		expect(line).toContain('passkeys');
		expect(line).toContain('WEBAUTHN_ALLOWED_ORIGINS');
	});

	it.each([
		['a trailing comment', 'WEBAUTHN_RP_ID=localhost # made-up comment'],
		['spaces around the value', 'WEBAUTHN_RP_ID=  localhost  '],
		['quotes', 'WEBAUTHN_RP_ID="localhost"']
	])('reads WEBAUTHN_RP_ID=localhost with %s (review C14)', async (_, line) => {
		await writeFile(envPath(), existing(`FIELD_ENCRYPTION_KEYS=${KEY}\n${line}`));
		expect(run().output).not.toContain('WEBAUTHN_RP_ID');
	});

	it('prints no WEBAUTHN_RP_ID note when it is localhost', async () => {
		await writeFile(envPath(), existing(`FIELD_ENCRYPTION_KEYS=${KEY}\nWEBAUTHN_RP_ID=localhost`));
		expect(run().output).not.toContain('WEBAUTHN_RP_ID');
	});
});

// Fixes from review (frontend#326). A missing key or a path with a space must still give a
// command that works when pasted, and the check must read .env the way the backend does.

/** The command after `marker` on its output line, without the colour codes. */
function commandAfter(output: string, marker: string) {
	// eslint-disable-next-line no-control-regex
	const plain = output.replace(/\x1b\[[0-9;]*m/g, '');
	const line = plain.split('\n').find((l) => l.includes(marker));
	expect(line, `no line with ${marker}`).toBeDefined();
	return line!.slice(line!.indexOf(marker) + marker.length).trim();
}

function runPasted(command: string) {
	return spawnSync('bash', ['-c', command], {
		encoding: 'utf8',
		cwd: root,
		env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }
	});
}

describe('dev-stack-env.sh with a backend path that has a space', () => {
	beforeEach(async () => {
		backend = join(root, 'back end');
		await mkdir(backend);
		await writeFile(join(backend, '.env.example'), EXAMPLE);
	});

	it('prints a generate command that runs when pasted, for an existing .env', async () => {
		await writeFile(envPath(), 'FIELD_ENCRYPTION_KEYS=\n');
		const pasted = runPasted(commandAfter(run().output, 'Generate a key with:'));
		expect(pasted.status).toBe(0);
		expect(pasted.stdout.trim()).toBe(KEY);
		expect((await readFile(uvLog, 'utf8')).split('\n')[0]).toBe(realpathSync(backend));
	});

	it.each([
		['uv fails', 'exit 1'],
		['uv prints junk', "printf '%s\\n' 'not-a-key'"]
	])('prints a retry command that runs when pasted, when %s', async (_name, body) => {
		await stubUv(body);
		const { status, output } = run();
		expect(status).not.toBe(0);
		await stubUv(`printf '%s\\n' '${KEY}'`);
		const pasted = runPasted(commandAfter(output, 'Try:'));
		expect(pasted.status).toBe(0);
		expect(pasted.stdout.trim()).toBe(KEY);
	});
});

describe('dev-stack-env.sh reads an existing .env like the backend', () => {
	it.each([
		['an export line', `export FIELD_ENCRYPTION_KEYS=${KEY}\n`],
		['a CRLF line', `FIELD_ENCRYPTION_KEYS=${KEY}\r\n`],
		[
			'a set line after an empty export line',
			`export FIELD_ENCRYPTION_KEYS=\nFIELD_ENCRYPTION_KEYS=${KEY}\n`
		],
		['two keys', `FIELD_ENCRYPTION_KEYS=${KEY},${KEY}\n`]
	])('prints no key note for %s', async (_name, text) => {
		await writeFile(envPath(), `${text}FRONTEND_URL=http://localhost:5173\n`);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).not.toContain('FIELD_ENCRYPTION_KEYS');
		expect(await readEnv()).toBe(`${text}FRONTEND_URL=http://localhost:5173\n`);
	});

	it.each([
		['only a carriage return', 'FIELD_ENCRYPTION_KEYS=\r\n'],
		['only a tab', 'FIELD_ENCRYPTION_KEYS=\t\n'],
		['only a comma', 'FIELD_ENCRYPTION_KEYS=,\n'],
		['only commas and spaces in quotes', 'FIELD_ENCRYPTION_KEYS=" , "\n'],
		['an empty export line', 'export FIELD_ENCRYPTION_KEYS=\n'],
		[
			'an empty export line after a set one',
			`FIELD_ENCRYPTION_KEYS=${KEY}\nexport FIELD_ENCRYPTION_KEYS=\n`
		]
	])('prints the key note and changes nothing for %s', async (_name, text) => {
		const before = `${text}FRONTEND_URL=http://localhost:5173\n`;
		await writeFile(envPath(), before);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).toContain('FIELD_ENCRYPTION_KEYS in the backend .env is missing or empty');
		expect(output).toContain(GENERATE);
		expect(await readEnv()).toBe(before);
	});

	it('says "missing or empty" when there is no key line', async () => {
		await writeFile(envPath(), 'FRONTEND_URL=http://localhost:5173\n');
		expect(run().output).toContain('FIELD_ENCRYPTION_KEYS in the backend .env is missing or empty');
	});
});

describe('dev-stack-env.sh with a .env that is not a regular file', () => {
	it('stops and writes nothing when .env is a directory', async () => {
		await mkdir(envPath());
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).toContain(envPath());
		expect(await readdir(envPath())).toEqual([]);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
		expect(existsSync(uvLog)).toBe(false);
	});

	it('stops and writes nothing when .env is a dangling symlink', async () => {
		const target = join(root, 'made-up-target');
		await symlink(target, envPath());
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).toContain(envPath());
		expect(lstatSync(envPath()).isSymbolicLink()).toBe(true);
		expect(existsSync(target)).toBe(false);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
		expect(existsSync(uvLog)).toBe(false);
	});

	it('never overwrites a .env that appears while the key is generated', async () => {
		await stubUv(`printf 'made-up existing\\n' >.env\nprintf '%s\\n' '${KEY}'`);
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).not.toContain(KEY);
		expect(await readEnv()).toBe('made-up existing\n');
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
	});
});

describe('dev-stack-env.sh keeps the key out of other commands', () => {
	it('does not pass the key as an argument to awk', async () => {
		const awkLog = join(root, 'awk.log');
		const realAwk = spawnSync('bash', ['-c', 'command -v awk'], { encoding: 'utf8' }).stdout.trim();
		await writeFile(
			join(bin, 'awk'),
			`#!/usr/bin/env bash\nprintf '%s\\n' "$@" >>'${awkLog}'\nexec '${realAwk}' "$@"\n`
		);
		await chmod(join(bin, 'awk'), 0o755);
		expect(run().status).toBe(0);
		expect(await readEnv()).toContain(`FIELD_ENCRYPTION_KEYS=${KEY}`);
		const logged = existsSync(awkLog) ? await readFile(awkLog, 'utf8') : '';
		expect(logged).not.toContain(KEY);
	});
});

// Fixes from the second review (frontend#326): a symlinked backend dir, a .env that turns into
// something else mid-run, a filesystem without hard links, and an unreadable .env.

describe('dev-stack-env.sh resolves the backend dir', () => {
	it('runs uv in the real dir when the backend path is a symlink', async () => {
		const link = join(root, 'backend-link');
		await symlink(backend, link);
		backend = link;
		expect(run().status).toBe(0);
		expect((await readFile(uvLog, 'utf8')).split('\n')[0]).toBe(realpathSync(link));
	});

	it('stops with a clear message when the backend dir does not exist', async () => {
		backend = join(root, 'made-up-missing');
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).toContain(`No backend directory at ${backend}`);
		expect(existsSync(backend)).toBe(false);
	});
});

describe('dev-stack-env.sh when .env changes during the run', () => {
	it('stops and writes no key when .env becomes a directory', async () => {
		await stubUv(`mkdir .env\nprintf '%s\\n' '${KEY}'`);
		const { status, output } = run();
		expect(status).not.toBe(0);
		expect(output).not.toContain(KEY);
		expect(await readdir(envPath())).toEqual([]);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
	});

	it('stops and writes no key when .env becomes a symlink to a directory', async () => {
		const elsewhere = join(root, 'made-up-elsewhere');
		await stubUv(`mkdir '${elsewhere}'\nln -s '${elsewhere}' .env\nprintf '%s\\n' '${KEY}'`);
		const { status } = run();
		expect(status).not.toBe(0);
		expect(await readdir(elsewhere)).toEqual([]);
		expect(lstatSync(envPath()).isSymbolicLink()).toBe(true);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
	});

	it('names the .env that appeared when the run stops', async () => {
		await stubUv(`printf 'made-up existing\\n' >.env\nprintf '%s\\n' '${KEY}'`);
		const { output } = run();
		expect(output).toContain(`${envPath()} appeared while the key was generated`);
	});
});

describe('dev-stack-env.sh on a filesystem without hard links', () => {
	it('still creates .env when ln always fails', async () => {
		await writeFile(
			join(bin, 'ln'),
			'#!/usr/bin/env bash\necho "made-up: no hard links" >&2\nexit 1\n'
		);
		await chmod(join(bin, 'ln'), 0o755);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).not.toContain('appeared');
		expect(await readEnv()).toContain(`FIELD_ENCRYPTION_KEYS=${KEY}`);
		expect((await stat(envPath())).mode & 0o777).toBe(0o600);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
	});
});

describe('dev-stack-env.sh with an unreadable .env', () => {
	// Root can read a mode 000 file, so the case cannot happen there.
	it.skipIf(process.getuid?.() === 0)('prints a note and carries on', async () => {
		await writeFile(envPath(), 'FIELD_ENCRYPTION_KEYS=\n');
		await chmod(envPath(), 0o000);
		const { status, output } = run();
		expect(status).toBe(0);
		expect(output).toContain(
			'Note: cannot read the backend .env, so FRONTEND_URL and FIELD_ENCRYPTION_KEYS were not checked.'
		);
		expect((await stat(envPath())).mode & 0o777).toBe(0);
		expect(existsSync(uvLog)).toBe(false);
	});
});

// Fixes from the third review (frontend#326): noclobber still opens a device or a symlink to
// one, and an unreadable .env.example was blamed on .env.

describe('dev-stack-env.sh when .env becomes a symlink to a device during the run', () => {
	it('stops and leaves a symlink to /dev/null in place', async () => {
		await stubUv(`ln -s /dev/null .env\nprintf '%s\\n' '${KEY}'`);
		const { status, output } = run();
		expect(status).toBe(1);
		expect(output).toContain(`${envPath()} is not a regular file`);
		expect(output).not.toContain('Set FIELD_ENCRYPTION_KEYS');
		expect(lstatSync(envPath()).isSymbolicLink()).toBe(true);
		expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
	});

	// /dev/full (every write fails) is Linux only.
	it.skipIf(!existsSync('/dev/full'))(
		'stops and does not remove a symlink to /dev/full',
		async () => {
			await stubUv(`ln -s /dev/full .env\nprintf '%s\\n' '${KEY}'`);
			const { status, output } = run();
			expect(status).toBe(1);
			expect(output).not.toContain('Nothing was left behind');
			expect(lstatSync(envPath()).isSymbolicLink()).toBe(true);
			expect((await readdir(backend)).sort()).toEqual(['.env', '.env.example']);
		}
	);
});

describe('dev-stack-env.sh with an unreadable .env.example', () => {
	// Root can read a mode 000 file, so the case cannot happen there.
	it.skipIf(process.getuid?.() === 0)(
		'stops before generating a key and names the file',
		async () => {
			const example = join(backend, '.env.example');
			await chmod(example, 0o000);
			const { status, output } = run();
			expect(status).toBe(1);
			expect(output).toContain(`Cannot read ${example}`);
			expect(existsSync(uvLog)).toBe(false);
			expect(existsSync(envPath())).toBe(false);
		}
	);
});

describe('dev-stack-env.sh when writing .env fails partway', () => {
	it('removes the .env it created and says nothing was left behind', async () => {
		// awk's output goes to .env, so this stub writes part of the file, then fails.
		await writeFile(
			join(bin, 'awk'),
			"#!/usr/bin/env bash\nprintf '%s\\n' 'SECRET_KEY=made-up-partial'\nexit 1\n"
		);
		await chmod(join(bin, 'awk'), 0o755);
		const { status, output } = run();
		expect(status).toBe(1);
		expect(output).toContain(`Could not write ${envPath()}. Nothing was left behind.`);
		expect(await readdir(backend)).toEqual(['.env.example']);
	});
});
