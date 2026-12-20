// Checks the locked dependencies of app/ and site/ for known vulnerabilities, for
// .github/workflows/audit.yml (frontend#468). Node built-ins only, and `pnpm audit` reads the lock
// files, so it runs with no install. Tested in src/audit-dependencies.test.ts.
//
//   node app/scripts/audit-dependencies.mjs
//     0 when neither project has a high or critical advisory, apart from accepted exceptions.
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
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');
const EXCEPTIONS_FILE = '.github/audit-exceptions.json';
const PROJECTS = ['app', 'site'];
const FIELDS = /** @type {const} */ (['id', 'package', 'project', 'reason', 'expires']);
// Severities that do not fail the audit. Any other word does, so a new one never passes silently.
const ALLOWED = ['info', 'low', 'moderate'];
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
				problem: `pnpm audit counts ${count} ${severity} vulnerabilities but lists ${found}. Use ${EXCEPTIONS_FILE}, not pnpm's own audit settings`
			};
		}
	}
	return { advisories };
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

/** @returns {unknown} */
function readExceptions() {
	let text;
	try {
		text = readFileSync(resolve(ROOT, EXCEPTIONS_FILE), 'utf8');
	} catch {
		throw new Unreadable(`could not read ${EXCEPTIONS_FILE}`);
	}
	try {
		return JSON.parse(text);
	} catch {
		throw new Unreadable(`${EXCEPTIONS_FILE} is not JSON`);
	}
}

/**
 * Audits both projects and returns the exit code.
 * @returns {number}
 */
function main() {
	const today = new Date().toISOString().slice(0, 10);
	const { accepted, problems } = checkExceptions(readExceptions(), today);
	for (const problem of problems) console.error(`${EXCEPTIONS_FILE}: ${problem}`);
	let failed = problems.length > 0;
	let unchecked = false;

	for (const project of PROJECTS) {
		const finished = spawnSync('pnpm', ['audit', '--json'], {
			cwd: resolve(ROOT, project),
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
			timeout: TIMEOUT
		});
		const { advisories, problem } = readAudit(finished);
		if (!advisories) {
			unchecked = true;
			console.error(`${project}: could not check: ${problem}`);
			if (finished.stderr?.trim()) console.error(finished.stderr.trim());
			continue;
		}
		const { findings, unused } = applyExceptions(project, advisories, accepted);
		for (const found of findings) {
			console.error(
				`${project}: ${found.package} ${found.versions}: ${found.severity} ${found.id}, patched in ${found.patched}, ${found.url}`
			);
		}
		for (const exception of unused) {
			console.error(
				`${project}: the exception for ${exception.package} ${exception.id} matches no current advisory. Remove it.`
			);
		}
		for (const exception of accepted) {
			if (exception.project === project && !unused.includes(exception)) {
				console.log(
					`${project}: ${exception.package} ${exception.id} is accepted until ${exception.expires}: ${line(exception.reason)}`
				);
			}
		}
		if (findings.length || unused.length) failed = true;
		if (!findings.length) {
			const other = advisories.some((advisory) => advisory.blocking) ? ' other' : '';
			console.log(`${project}: no${other} high or critical vulnerability`);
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
		console.error(error.message);
		process.exitCode = 3;
	}
}
