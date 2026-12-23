import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// `sideEffects` in package.json tells the bundler that importing a module does nothing by itself, so
// it leaves out each module whose exports a page doesn't use (frontend#863). A module that does do
// something when it loads can then be dropped without a word. So each one is named here.
const EXPECTED: Record<string, string> = {
	'lib/domain/zod.ts':
		'Turns off the eval probe. Listed in package.json, because it only re-exports.',
	'lib/features/auth/reauth.svelte.ts':
		"Clears its own prompt. Runs whenever the prompt's code is used.",
	'lib/features/organizer/event-match-answers.ts': 'Clears its own answers.',
	'lib/features/organizer/services.ts': 'Clears its own state.',
	'lib/features/notifications/wording.ts': 'A type check only. Does nothing.'
};

const src = fileURLToPath(new URL('.', import.meta.url));
const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
	.map((file) => file.replaceAll('\\', '/'))
	.filter(
		(file) =>
			file.endsWith('.ts') &&
			!/\.(test|d)\.ts$/.test(file) &&
			!/^(service-worker\/|lib\/mocks\/|lib\/api\/generated\/|test-env\.ts$)/.test(file)
	);

/** Does the module run something when it loads, past declaring and importing things? */
function hasTopLevelEffect(code: string): boolean {
	const source = ts.createSourceFile('module.ts', code, ts.ScriptTarget.Latest);
	return source.statements.some(
		(statement) =>
			(ts.isImportDeclaration(statement) && !statement.importClause) ||
			ts.isExpressionStatement(statement) ||
			ts.isIfStatement(statement) ||
			ts.isIterationStatement(statement, false) ||
			ts.isTryStatement(statement) ||
			ts.isBlock(statement)
	);
}

describe('modules with an effect when they load', () => {
	it('finds one, and only in a module that has it', () => {
		expect(hasTopLevelEffect("import { a } from './a.js';\nexport const b = a();")).toBe(false);
		expect(hasTopLevelEffect("import './a.js';")).toBe(true);
		expect(hasTopLevelEffect('session.onLeave(() => {});')).toBe(true);
	});

	it('are the known ones. Add a new one here, and to package.json if it must always run', () => {
		const found = files.filter((file) => hasTopLevelEffect(readFileSync(src + file, 'utf8')));
		expect(found.sort()).toEqual(Object.keys(EXPECTED).sort());
	});

	it('keeps the one that must always run in package.json', () => {
		const { sideEffects } = JSON.parse(readFileSync(`${src}../package.json`, 'utf8'));
		expect(sideEffects).toEqual(['**/*.css', './src/lib/domain/zod.ts']);
	});
});
