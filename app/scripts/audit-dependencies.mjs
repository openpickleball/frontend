// Checks the locked dependencies of app/ and site/ for known vulnerabilities, for
// .github/workflows/audit.yml (frontend#468). Node built-ins only, and `pnpm audit` reads the lock
// files, so it runs with no install. Tested in src/audit-dependencies.test.ts.
//
//   node app/scripts/audit-dependencies.mjs
//     0 when every locked package comes from the npm registry and none has a high or critical
//       advisory, apart from accepted exceptions.
//     1 with each finding and each problem in the exceptions file on stderr.
//     3 when a project or the exceptions file could not be checked, whatever else was found.
//
// The exceptions are in .github/audit-exceptions.json. Each one covers one advisory in one package
// of one project, until its expiry date:
//
//   {
//     "exceptions": [
//       {
//         "id": "GHSA-xxxx-xxxx-xxxx",
//         "package": "example-package",
//         "project": "app",
//         "reason": "Why it does not affect OPEN, or why it cannot be fixed yet.",
//         "expires": "2027-01-31"
//       }
//     ]
//   }
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');
const EXCEPTIONS_FILE = '.github/audit-exceptions.json';
const PROJECTS = ['app', 'site'];
const LOCK_FILE = 'pnpm-lock.yaml';
const REGISTRY = 'https://registry.npmjs.org/';
// Both flags win over the settings of the person or machine that runs the audit: `optional: false`
// would hide optional dependencies, and another registry could answer with nothing.
const AUDIT = ['audit', '--json', '--optional', `--registry=${REGISTRY}`];
const FIELDS = /** @type {const} */ (['id', 'package', 'project', 'reason', 'expires']);
// Severities that do not fail the audit. Any other word does, so a new one never passes silently.
const ALLOWED = ['info', 'low', 'moderate'];
// What pnpm writes at the top of a lockfile for `packageExtensions` and for a .pnpmfile.cjs.
const CHECKSUM = /^(packageExtensions|pnpmfile)Checksum: sha256-[A-Za-z0-9+/]{43}=$/;
// An exact version, with the hash corepack may add.
const PACKAGE_MANAGER = /^pnpm@\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/;
const ADVISORY_ID = /^GHSA(-[0-9a-z]{4}){3}$/;
// A stalled registry must end as a failed check before the workflow's own time limit.
const TIMEOUT = 180_000;

/**
 * @typedef {Record<string, unknown>} Json
 */

/**
 * @typedef {object} Advisory
 * @property {string} id
 * @property {string} package
 * @property {string} severity
 * @property {boolean} blocking Whether the severity fails the audit.
 * @property {string} versions The locked versions it affects.
 * @property {string} patched
 * @property {string} url
 */

/**
 * @typedef {Record<typeof FIELDS[number], string>} Exception
 */

/**
 * The parts of a finished `pnpm audit --json` that are read, as spawnSync returns them.
 * @typedef {object} Finished
 * @property {number | null} status
 * @property {string | null} [signal]
 * @property {Error} [error]
 * @property {string | null} stdout
 */

/**
 * An object, or undefined for anything else.
 * @param {unknown} value
 * @returns {Json | undefined}
 */
const object = (value) =>
	typeof value === 'object' && value !== null && !Array.isArray(value)
		? /** @type {Json} */ (value)
		: undefined;

/**
 * A string on one line, or "unknown".
 * @param {unknown} value
 */
const line = (value) =>
	typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ') : 'unknown';

/**
 * One advisory of pnpm's report.
 * @param {Json} entry
 * @returns {Advisory}
 */
function toAdvisory(entry) {
	const findings = Array.isArray(entry.findings) ? entry.findings : [];
	const severity = line(entry.severity);
	return {
		id: line(entry.github_advisory_id),
		package: line(entry.module_name),
		severity,
		blocking: !ALLOWED.includes(severity),
		versions: findings.map((finding) => line(object(finding)?.version)).join(', ') || 'unknown',
		patched: line(entry.patched_versions),
		url: line(entry.url)
	};
}

/**
 * The advisories of one `pnpm audit --json`, or the problem that makes it no check at all. pnpm
 * exits 1 both for advisories and for a registry error, so the exit code and the output must agree.
 * @param {Finished} finished
 * @returns {{ advisories?: Advisory[], problem?: string }}
 */
export function readAudit({ status, signal, error, stdout }) {
	if (error) return { problem: `pnpm audit did not run (${error.message})` };
	if (signal) return { problem: `pnpm audit was stopped by ${signal}` };

	let output;
	try {
		output = object(JSON.parse(stdout ?? ''));
	} catch {
		return { problem: `pnpm audit exited ${status} and printed no readable JSON` };
	}
	const listed = object(output?.advisories);
	const counts = object(object(output?.metadata)?.vulnerabilities);
	if (!listed || !counts) {
		return { problem: `pnpm audit exited ${status} and printed no audit report` };
	}

	const entries = Object.values(listed).map(object);
	const advisories = entries.filter((entry) => entry !== undefined).map(toAdvisory);
	if (advisories.length !== entries.length) {
		return { problem: 'pnpm audit listed an advisory that cannot be read' };
	}
	if (status !== (advisories.length ? 1 : 0)) {
		return { problem: `pnpm audit exited ${status} but listed ${advisories.length} advisories` };
	}
	// pnpm counts every advisory, also one that its own ignore settings drop from the list.
	for (const severity of ['high', 'critical']) {
		const found = advisories.filter((advisory) => advisory.severity === severity).length;
		const count = counts[severity];
		if (typeof count !== 'number') {
			return { problem: `pnpm audit gave no count of ${severity} vulnerabilities` };
		}
		if (count !== found) {
			return {
				problem: `pnpm audit counts ${count} ${severity} vulnerabilities but lists ${found}`
			};
		}
	}
	return { advisories };
}

/**
 * Whether a lockfile entry is a version from the npm registry. Anything else is not, also a form
 * that pnpm may add later: pnpm audit asks the registry about a name and a version, so it says
 * nothing about a package from git, another host or a folder.
 * @param {string} key Such as `@scope/name@1.0.0`.
 * @param {string} resolution What stands between the braces of its resolution.
 */
function fromRegistry(key, resolution) {
	const [, name, base, version] =
		/^((?:@[\w.-]+\/)?([\w.-]+))@(\d+\.\d+\.\d+[\w.+-]*)$/.exec(key) ?? [];
	const [, tarball] = /^integrity: sha\d+-[\w+/=]+(?:, tarball: (\S+))?$/.exec(resolution) ?? [
		undefined,
		null
	];
	if (!name || tarball === null) return false;
	return tarball === undefined || tarball === `${REGISTRY}${name}/-/${base}-${version}.tgz`;
}

/**
 * The packages of a lockfile that do not come from the npm registry, or the problem that makes it
 * unreadable. Node has no YAML parser, so this reads only the exact layout pnpm writes, and any
 * line of another shape is a problem.
 * @param {string} text
 * @returns {{ foreign?: string[], problem?: string }}
 */
export function checkLockfile(text) {
	// Other characters that YAML may read as a line break.
	if (/[\r\u0085\u2028\u2029]/.test(text)) {
		return { problem: `${LOCK_FILE} has an unknown line break` };
	}
	/** @type {Set<string>} */
	const foreign = new Set();
	let section = '';
	let packages = 0;
	let versions = 0;
	/** The package whose resolution has not come yet. */
	let open = '';

	for (const [index, content] of text.split('\n').entries()) {
		if (!content) continue;
		const problem = `${LOCK_FILE} line ${index + 1} has a form this audit does not know`;
		const inPackages = section === 'packages';
		const key = inPackages ? /^ {2}(?:'([^']+)'|([^\s'"?][^\s'"]*)):$/.exec(content) : null;
		// Every package has one resolution, before the next package or section.
		if (open && !content.startsWith('    ')) return { problem };

		if (!content.startsWith(' ')) {
			if (content === '---') section = '';
			else if (content === "lockfileVersion: '9.0'") versions += 1;
			else if (CHECKSUM.test(content)) continue;
			else if (/^[a-zA-Z]+:$/.test(content)) section = content.slice(0, -1);
			else return { problem };
		} else if (key) {
			open = key[1] ?? key[2];
			packages += 1;
		} else if (inPackages) {
			const resolution = /^ {4}resolution: \{(.*)\}$/.exec(content);
			if (resolution) {
				if (!open) return { problem };
				if (!fromRegistry(open, resolution[1])) foreign.add(open);
				open = '';
			} else if (!/^( {4}[a-zA-Z]+:| {6})/.test(content) || /^ {4}resolution:/.test(content)) {
				return { problem };
			}
		} else {
			// A linked folder has no entry under packages, only a place where it is used.
			const link = /^ +(?:'[^']+'|[^\s:]+): '?(link:[^']*)'?$/.exec(content);
			if (link && !content.trimStart().startsWith('specifier:')) foreign.add(link[1]);
		}
	}
	if (open || !versions || !packages) {
		return { problem: `${LOCK_FILE} is not a whole version 9.0 lockfile` };
	}
	return { foreign: [...foreign] };
}

/**
 * Whether a text is a real calendar date, YYYY-MM-DD.
 * @param {string} text
 */
function isDate(text) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
	const date = new Date(`${text}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/**
 * What each field of an exception must be, beyond a text with no space around it.
 * @type {Record<typeof FIELDS[number], [string, (value: string) => boolean]>}
 */
const RULES = {
	id: ['a GitHub advisory id such as GHSA-xxxx-xxxx-xxxx', (value) => ADVISORY_ID.test(value)],
	package: ['a package name', () => true],
	project: [`one of ${PROJECTS.join(', ')}`, (value) => PROJECTS.includes(value)],
	reason: ['a reason', () => true],
	expires: ['a date, YYYY-MM-DD', isDate]
};

/**
 * The exceptions that apply today, and what is wrong with the others.
 * @param {unknown} data The parsed exceptions file.
 * @param {string} today YYYY-MM-DD, in UTC.
 * @returns {{ accepted: Exception[], problems: string[] }}
 */
export function checkExceptions(data, today) {
	const entries = object(data)?.exceptions;
	if (!Array.isArray(entries)) {
		throw new Unreadable(`${EXCEPTIONS_FILE} has no "exceptions" list`);
	}
	/** @type {Exception[]} */
	const accepted = [];
	/** @type {string[]} */
	const problems = [];
	const seen = new Set();

	for (const [index, item] of entries.entries()) {
		const name = `exception ${index + 1}`;
		const entry = object(item);
		if (!entry) {
			problems.push(`${name}: not an object`);
			continue;
		}
		const wrong = FIELDS.filter((field) => {
			const value = entry[field];
			return (
				typeof value !== 'string' || !value || value !== value.trim() || !RULES[field][1](value)
			);
		}).map((field) => `${name}: ${field} must be ${RULES[field][0]}`);
		for (const field of Object.keys(entry)) {
			if (!FIELDS.some((known) => known === field)) {
				wrong.push(`${name}: unknown field ${line(field)}`);
			}
		}
		if (wrong.length) {
			problems.push(...wrong);
			continue;
		}
		const exception = /** @type {Exception} */ (entry);
		const key = JSON.stringify([exception.id, exception.package, exception.project]);
		if (seen.has(key)) {
			problems.push(`${name}: duplicate of ${exception.id} for ${line(exception.package)}`);
		} else if (exception.expires < today) {
			problems.push(
				`${name}: ${exception.id} for ${line(exception.package)} expired on ${exception.expires}. Fix it or review it again`
			);
		} else {
			accepted.push(exception);
		}
		seen.add(key);
	}
	return { accepted, problems };
}

/**
 * One project's findings that no exception covers, and its exceptions that cover nothing.
 * @param {string} project
 * @param {Advisory[]} advisories
 * @param {Exception[]} accepted
 * @returns {{ findings: Advisory[], unused: Exception[] }}
 */
export function applyExceptions(project, advisories, accepted) {
	const own = accepted.filter((exception) => exception.project === project);
	/**
	 * @param {Exception} exception
	 * @param {Advisory} advisory
	 */
	const covers = (exception, advisory) =>
		exception.id === advisory.id && exception.package === advisory.package;
	return {
		findings: advisories.filter(
			(advisory) => advisory.blocking && !own.some((exception) => covers(exception, advisory))
		),
		unused: own.filter((exception) => !advisories.some((advisory) => covers(exception, advisory)))
	};
}

class Unreadable extends Error {}

/**
 * A file of the repository, or undefined when it cannot be read.
 * @param {string} path
 */
function read(path) {
	try {
		return readFileSync(resolve(ROOT, path), 'utf8');
	} catch {
		return undefined;
	}
}

// Each message is one line, whatever an exception, a lockfile or pnpm put in it. A line of its own
// could be a command to the workflow.
/** @param {string} message */
const print = (message) => console.log(line(message));
/** @param {string} message */
const warn = (message) => console.error(line(message));

/** @returns {unknown} */
function readExceptions() {
	const text = read(EXCEPTIONS_FILE);
	if (text === undefined) throw new Unreadable(`could not read ${EXCEPTIONS_FILE}`);
	try {
		return JSON.parse(text);
	} catch {
		throw new Unreadable(`${EXCEPTIONS_FILE} is not JSON`);
	}
}

/**
 * The exact pnpm version a project names, such as pnpm@12.18.0, or undefined.
 * @param {string} project
 */
function packageManager(project) {
	let value;
	try {
		value = object(JSON.parse(read(`${project}/package.json`) ?? ''))?.packageManager;
	} catch {
		return undefined;
	}
	return typeof value === 'string' && PACKAGE_MANAGER.test(value) ? value : undefined;
}

/** @param {unknown} error */
const reason = (error) => (error instanceof Error ? error.message : 'unknown');

/**
 * Runs `pnpm audit` on one lockfile, in a temporary folder that holds nothing else but a request
 * for the project's pnpm version. pnpm warns and runs the installed version when it cannot verify
 * that one. In the project's folder, pnpm would follow its settings to another lockfile and run
 * its .pnpmfile.cjs. The folder is outside the repository, because pnpm also looks for settings in
 * the folders above.
 * @param {string} project
 * @param {string} manager
 * @param {string} lock
 * @returns {Finished & { stderr?: string | null }}
 */
function audit(project, manager, lock) {
	let folder;
	try {
		const parent = realpathSync(tmpdir());
		if (`${parent}${sep}`.startsWith(`${ROOT}${sep}`)) throw new Error('it is in the repository');
		folder = mkdtempSync(join(parent, 'audit-dependencies-'));
	} catch (error) {
		throw new Unreadable(`no temporary folder (${reason(error)})`);
	}
	try {
		try {
			const manifest = JSON.stringify({ private: true, packageManager: manager });
			writeFileSync(join(folder, 'package.json'), manifest);
			writeFileSync(join(folder, LOCK_FILE), lock);
		} catch (error) {
			throw new Unreadable(`could not write the temporary folder (${reason(error)})`);
		}
		return spawnSync('pnpm', AUDIT, {
			cwd: folder,
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
			timeout: TIMEOUT
		});
	} finally {
		// Only a warning: an error here would replace the result, or the error, of the audit.
		try {
			rmSync(folder, { recursive: true, force: true });
		} catch (error) {
			warn(`${project}: could not remove the temporary folder ${folder} (${reason(error)})`);
		}
	}
}

/**
 * One project's packages from outside the registry and its advisories, or the problem that stopped
 * the check, with what pnpm said about it. The lockfile is read once, so pnpm audits the same text
 * that was checked.
 * @param {string} project
 * @returns {{ foreign?: string[], advisories?: Advisory[], problem?: string, said?: string | null }}
 */
function checkProject(project) {
	const lock = read(`${project}/${LOCK_FILE}`);
	if (lock === undefined) return { problem: `could not read ${LOCK_FILE}` };
	const { foreign, problem } = checkLockfile(lock);
	if (!foreign) return { problem };
	const manager = packageManager(project);
	if (!manager) return { foreign, problem: 'package.json names no exact pnpm version' };
	try {
		const finished = audit(project, manager, lock);
		return { foreign, ...readAudit(finished), said: finished.stderr };
	} catch (error) {
		if (!(error instanceof Unreadable)) throw error;
		return { foreign, problem: error.message };
	}
}

/**
 * Audits both projects and returns the exit code.
 * @returns {number}
 */
function main() {
	const today = new Date().toISOString().slice(0, 10);
	const { accepted, problems } = checkExceptions(readExceptions(), today);
	for (const problem of problems) warn(`${EXCEPTIONS_FILE}: ${problem}`);
	let failed = problems.length > 0;
	let unchecked = false;

	for (const project of PROJECTS) {
		const { foreign, advisories, problem, said } = checkProject(project);
		for (const name of foreign ?? []) {
			warn(
				`${project}: ${name} does not come from the npm registry, so it cannot be checked. Use a published version`
			);
		}
		if (!foreign || !advisories) {
			unchecked = true;
			warn(`${project}: could not check: ${problem}`);
			if (said?.trim()) warn(`${project}: pnpm said: ${said}`);
			continue;
		}
		const { findings, unused } = applyExceptions(project, advisories, accepted);
		for (const found of findings) {
			warn(
				`${project}: ${found.package} ${found.versions}: ${found.severity} ${found.id}, patched in ${found.patched}, ${found.url}`
			);
		}
		for (const exception of unused) {
			warn(
				`${project}: the exception for ${exception.package} ${exception.id} matches no current advisory. Remove it.`
			);
		}
		for (const exception of accepted) {
			if (exception.project === project && !unused.includes(exception)) {
				print(
					`${project}: ${exception.package} ${exception.id} is accepted until ${exception.expires}: ${line(exception.reason)}`
				);
			}
		}
		if (foreign.length || findings.length || unused.length) failed = true;
		if (!foreign.length && !findings.length) {
			const other = advisories.some((advisory) => advisory.blocking) ? ' other' : '';
			print(`${project}: no${other} high or critical vulnerability`);
		}
	}
	if (unchecked) return 3;
	return failed ? 1 : 0;
}

/**
 * Whether this file is the script node was asked to run, also through a symlinked path.
 * @param {string | undefined} path
 */
function isMain(path) {
	if (!path) return false;
	try {
		return import.meta.url === pathToFileURL(realpathSync(path)).href;
	} catch {
		return false;
	}
}

if (isMain(process.argv[1])) {
	try {
		process.exitCode = main();
	} catch (error) {
		if (!(error instanceof Unreadable)) throw error;
		warn(error.message);
		process.exitCode = 3;
	}
}
