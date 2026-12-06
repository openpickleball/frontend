// The decisions of the release workflow (.github/workflows/deploy-app.yml, frontend#450), on
// doctl's JSON. Node built-ins only, so the workflow runs it with no install. Tested in
// src/deploy-app*.test.ts.
//
//   node scripts/deploy-app.mjs check <app.json> <deployments.json>
//     0 when the app can be deployed, 1 with each problem on stderr.
//   node scripts/deploy-app.mjs id <create-deployment.json>
//     Prints the new deployment's id. 1 when there is none.
//   node scripts/deploy-app.mjs error <doctl-output.json>
//     Prints each errors[].detail on its own line, and nothing else of the output.
//   node scripts/deploy-app.mjs status <deployment.json> --commit <sha> [--repo <path>]
//     Prints "<id> <phase> <built commit or none>". 0 live, 1 failed or wrong commit, 2 waiting.
//     With --repo, an ACTIVE build of another commit whose app/ files are the tagged commit's
//     is live, with a warning on stderr.
//
// Every command exits 3 when it cannot read its input or its arguments, and never prints the
// input: the app JSON holds the spec's encrypted secret values. Only ids, phases, component
// names, digests and commits are printed.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// The backend components. A release redeploys them on the digest the live spec names.
const KINDS = /** @type {const} */ (['services', 'workers', 'jobs']);
// Phases a deployment does not leave. Any other phase is a deployment still in flight.
const DONE = ['ACTIVE', 'SUPERSEDED', 'ERROR', 'CANCELED'];
const FAILED = ['ERROR', 'CANCELED', 'SUPERSEDED'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @typedef {Record<string, unknown>} Json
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
 * doctl prints one object in an array. A bare object is read the same way.
 * @param {unknown} output
 * @returns {Json | undefined}
 */
const first = (output) => object(Array.isArray(output) ? output[0] : output);

/**
 * A list of objects from an array, or from one bare object.
 * @param {unknown} output
 * @returns {Json[]}
 */
const items = (output) => {
	const list = Array.isArray(output) ? output : [output];
	return list.map(object).filter((item) => item !== undefined);
};

/**
 * A string, made safe for one word on one line.
 * @param {unknown} value
 * @param {string} fallback
 */
const word = (value, fallback) =>
	typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, '_') : fallback;

/**
 * Each backend component of a spec, as "kind/name", with its image digest or null.
 * @param {unknown} spec
 * @returns {Map<string, string | null>}
 */
function components(spec) {
	/** @type {Map<string, string | null>} */
	const found = new Map();
	const fields = object(spec) ?? {};
	for (const kind of KINDS) {
		for (const component of items(fields[kind] ?? [])) {
			const digest = object(component.image)?.digest;
			found.set(
				`${kind}/${word(component.name, 'unnamed')}`,
				typeof digest === 'string' && digest.trim() ? word(digest, '') : null
			);
		}
	}
	return found;
}

/**
 * When a deployment was created, in milliseconds, or NaN when doctl gave no readable time.
 * @param {Json} deployment
 */
const created = (deployment) =>
	typeof deployment.created_at === 'string' ? Date.parse(deployment.created_at) : NaN;

/**
 * A value as JSON with every object's keys sorted, so two specs compare by content. Never
 * printed: a spec holds encrypted secret values.
 * @param {unknown} value
 * @returns {string}
 */
function canonical(value) {
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
	const fields = object(value);
	if (fields) {
		const keys = Object.keys(fields).sort();
		return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(fields[key])}`).join(',')}}`;
	}
	return JSON.stringify(value) ?? 'null';
}

/**
 * Whether two listed deployments carry the same spec. A missing spec counts as different.
 * @param {Json | undefined} one
 * @param {Json | undefined} other
 */
const sameSpec = (one, other) =>
	object(one?.spec) !== undefined &&
	object(other?.spec) !== undefined &&
	canonical(one?.spec) === canonical(other?.spec);

/**
 * Why the app cannot be deployed now, or an empty list when it can:
 * - no deployment in flight: none in progress or pending, and none created at or after the
 *   active deployment in a phase that is not final (an older one stuck in such a phase is
 *   ignored);
 * - no deployment created at or after the active one (other than it) that ended with another
 *   spec, which would be a spec change that is not live. One with the same spec, such as a
 *   failed frontend release, does not block;
 * - an active deployment with an id;
 * - a live spec and an active deployment spec, each with backend components, and every backend
 *   component on the same image digest in both;
 * - a live spec equal to the active deployment's spec (canonical JSON), so no spec change is
 *   waiting to go live.
 * @param {unknown} appOutput `doctl apps get <id> -o json`
 * @param {unknown} deploymentsOutput `doctl apps list-deployments <id> -o json`
 * @returns {string[]}
 */
export function checkApp(appOutput, deploymentsOutput) {
	const app = first(appOutput);
	if (!app) return ['doctl returned no app'];
	const problems = [];

	for (const [field, state] of [
		['in_progress_deployment', 'in progress'],
		['pending_deployment', 'pending']
	]) {
		const flight = object(app[field]);
		if (flight) {
			problems.push(
				`deployment ${word(flight.id, 'unknown')} is ${state} (${word(flight.phase, 'UNKNOWN')})`
			);
		}
	}

	const active = object(app.active_deployment);
	const deployments = items(deploymentsOutput);
	const activeId = active ? word(active.id, '') : '';
	// With no id, the active deployment matches no listed one, so nothing is compared with itself.
	const listedActive = activeId
		? deployments.find((deployment) => word(deployment.id, '') === activeId)
		: undefined;
	let since = listedActive ? created(listedActive) : NaN;
	if (Number.isNaN(since) && active) since = created(active);
	const timeless = active !== undefined && Number.isNaN(since);
	if (timeless) problems.push('the active deployment has no readable time');
	// With no id, no time, or no entry in the list, the active deployment's spec cannot be compared
	// with newer ones, so the rule below is skipped and the run refuses on that problem alone.
	// A time that cannot be read counts as not older, and an equal time with another id as newer,
	// so the check stays on the safe side.
	for (const deployment of deployments) {
		const time = created(deployment);
		if (time < since) continue;
		const id = word(deployment.id, 'unknown');
		const phase = word(deployment.phase, 'UNKNOWN');
		if (!DONE.includes(phase)) {
			problems.push(`deployment ${id} is ${phase}`);
		} else if (
			listedActive &&
			!timeless &&
			id !== activeId &&
			!sameSpec(deployment, listedActive)
		) {
			problems.push(
				`deployment ${id} is newer than the active one and ended ${phase}: its spec change is not live. Roll it back or fix it in the backend first`
			);
		}
	}

	if (!active) return [...problems, 'the app has no active deployment'];
	if (!activeId) {
		problems.push('the active deployment has no id');
	} else if (!listedActive) {
		problems.push(
			`the active deployment ${word(active.id, 'unknown')} is not in the deployment list`
		);
	}

	const liveSpec = object(app.spec);
	const activeSpec = object(active.spec);
	if (!liveSpec) problems.push('the app has no live spec');
	if (!activeSpec) problems.push('the active deployment has no spec');
	if (!liveSpec || !activeSpec) return problems;
	const before = problems.length;
	const live = components(liveSpec);
	const running = components(activeSpec);
	if (live.size === 0) problems.push('the live spec has no backend components');
	if (running.size === 0) problems.push("the active deployment's spec has no backend components");
	for (const [name, digest] of live) {
		if (!running.has(name)) {
			problems.push(`${name} is in the live spec but not in the active deployment`);
		} else if (digest === null || running.get(name) === null) {
			problems.push(`${name} has no image digest`);
		} else if (digest !== running.get(name)) {
			problems.push(
				`${name}: the live spec names ${digest}, the active deployment runs ${running.get(name)}`
			);
		}
	}
	for (const name of running.keys()) {
		if (!live.has(name)) {
			problems.push(`${name} is in the active deployment but not in the live spec`);
		}
	}
	// Any other change, such as an env value, a route or a size: the live spec is ahead of what
	// runs. Only checked when the components agree, which already explain a difference otherwise.
	if (problems.length === before && canonical(liveSpec) !== canonical(activeSpec)) {
		problems.push(
			'the live spec differs from what the active deployment runs: a spec change is not live. Roll it back or deploy it from the backend first'
		);
	}
	return problems;
}

/**
 * The new deployment's id from `doctl apps create-deployment <id> -o json`, or null.
 * @param {unknown} output
 * @returns {string | null}
 */
export function deploymentId(output) {
	const id = first(output)?.id;
	return typeof id === 'string' && UUID.test(id) ? id : null;
}

/**
 * The `errors[].detail` strings of doctl's error JSON, each on one line. Nothing else.
 * @param {unknown} output
 * @returns {string[]}
 */
export function errorDetails(output) {
	return items(first(output)?.errors ?? [])
		.map((error) => error.detail)
		.filter((detail) => typeof detail === 'string')
		.map((detail) => detail.replace(/\s*[\r\n]+\s*/g, ' ').trim());
}

/**
 * @typedef {object} Status
 * @property {string | null} id
 * @property {string} phase
 * @property {string | null} builtCommit The `app` static site's source commit.
 * @property {'live' | 'wrong-commit' | 'failed' | 'waiting'} outcome
 * @property {string} [warning] Set when the build is another commit with the same app/ files.
 */

const SHA = /^[0-9a-f]{40}$/;

/**
 * @typedef {object} Timeouts
 * @property {number} fetch Milliseconds for a fetch from origin.
 * @property {number} git Milliseconds for any other git call.
 */

// A stalled git call must not outlast the workflow's 30-minute wait: it ends as "not comparable".
/** @type {Timeouts} */
const TIMEOUTS = { fetch: 60_000, git: 10_000 };

/**
 * The app/ tree of a commit in a repository, fetching the commit from origin if it is missing,
 * or null. Git runs with an argument list, never a shell, and only on a validated hash.
 * @param {string} repo
 * @param {string} commit 40 lowercase hex.
 * @param {Timeouts} timeouts
 * @returns {string | null}
 */
function appTree(repo, commit, timeouts) {
	/**
	 * @param {number} timeout
	 * @param {string[]} args
	 */
	const git = (timeout, ...args) =>
		execFileSync('git', ['-C', repo, ...args], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
			timeout
		}).trim();
	try {
		git(timeouts.git, 'cat-file', '-e', `${commit}^{commit}`);
	} catch {
		try {
			git(timeouts.fetch, 'fetch', '--quiet', 'origin', commit);
		} catch {
			// Not on origin either: rev-parse below finds nothing.
		}
	}
	try {
		return git(timeouts.git, 'rev-parse', '--verify', '--quiet', `${commit}:app`) || null;
	} catch {
		return null;
	}
}

/**
 * Whether two commits have the same app/ files. False when either is not 40 lowercase hex, so no
 * other value reaches git, or when either tree cannot be read.
 * @param {string} repo
 * @param {string} built
 * @param {string} commit
 * @param {Timeouts} timeouts
 */
function sameAppTree(repo, built, commit, timeouts) {
	if (!SHA.test(built) || !SHA.test(commit)) return false;
	const builtTree = appTree(repo, built, timeouts);
	return builtTree !== null && builtTree === appTree(repo, commit, timeouts);
}

/**
 * Where a deployment stands, from `doctl apps get-deployment <app> <id> -o json`.
 * @param {unknown} output
 * @param {string} commit The tagged commit.
 * @param {string} [repo] A clone to compare app/ trees in. Without it, only the tagged commit is
 *   live.
 * @param {Timeouts} [timeouts] Limits for the git calls; a test passes small ones.
 * @returns {Status}
 */
export function deploymentStatus(output, commit, repo, timeouts = TIMEOUTS) {
	const deployment = first(output);
	const id = deployment ? word(deployment.id, '') || null : null;
	const phase = word(deployment?.phase, 'UNKNOWN');
	const site = items(deployment?.static_sites ?? []).find((s) => s.name === 'app');
	const hash = site?.source_commit_hash;
	const builtCommit = typeof hash === 'string' && hash ? word(hash, '') : null;
	/** @type {Status['outcome']} */
	let outcome = 'waiting';
	if (phase === 'ACTIVE') {
		if (builtCommit === commit) outcome = 'live';
		else if (repo && builtCommit && sameAppTree(repo, builtCommit, commit, timeouts)) {
			return {
				id,
				phase,
				builtCommit,
				outcome: 'live',
				warning: `The build is commit ${builtCommit}, whose app/ files are the same as the tag's (${commit}).`
			};
		} else outcome = 'wrong-commit';
	} else if (FAILED.includes(phase)) outcome = 'failed';
	return { id, phase, builtCommit, outcome };
}

class Unreadable extends Error {}

/**
 * Reads and parses a JSON file. The message never holds the file's content.
 * @param {string | undefined} path
 * @returns {Promise<unknown>}
 */
async function readJson(path) {
	if (!path) throw new Unreadable('a file argument is missing');
	let text;
	try {
		text = await readFile(path, 'utf8');
	} catch {
		throw new Unreadable(`could not read ${path}`);
	}
	try {
		return JSON.parse(text);
	} catch {
		throw new Unreadable(`${path} is not JSON`);
	}
}

/**
 * Runs one command and returns its exit code.
 * @param {string[]} args
 * @returns {Promise<number>}
 */
async function main(args) {
	const [command, ...rest] = args;
	switch (command) {
		case 'check': {
			const problems = checkApp(await readJson(rest[0]), await readJson(rest[1]));
			for (const problem of problems) console.error(problem);
			return problems.length ? 1 : 0;
		}
		case 'id': {
			const id = deploymentId(await readJson(rest[0]));
			if (!id) {
				console.error('doctl gave no deployment id');
				return 1;
			}
			console.log(id);
			return 0;
		}
		case 'error': {
			const details = errorDetails(await readJson(rest[0]));
			for (const detail of details.length ? details : ['doctl gave no error detail']) {
				console.log(detail);
			}
			return 0;
		}
		case 'status': {
			const flag = rest.indexOf('--commit');
			const commit = flag === -1 ? undefined : rest[flag + 1];
			if (!commit) throw new Unreadable('status needs --commit <sha>');
			const repoFlag = rest.indexOf('--repo');
			const repo = repoFlag === -1 ? undefined : rest[repoFlag + 1];
			if (repoFlag !== -1 && !repo) throw new Unreadable('--repo needs a path');
			const status = deploymentStatus(await readJson(rest[0]), commit, repo);
			console.log(`${status.id ?? 'unknown'} ${status.phase} ${status.builtCommit ?? 'none'}`);
			if (status.warning) console.error(status.warning);
			return { live: 0, 'wrong-commit': 1, failed: 1, waiting: 2 }[status.outcome];
		}
		default:
			throw new Unreadable('usage: deploy-app.mjs check|id|error|status ...');
	}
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
		process.exitCode = await main(process.argv.slice(2));
	} catch (error) {
		if (!(error instanceof Unreadable)) throw error;
		console.error(error.message);
		process.exitCode = 3;
	}
}
