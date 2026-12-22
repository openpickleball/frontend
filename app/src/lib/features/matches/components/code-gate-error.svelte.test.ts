/** The matches' code gate blames the connection only when there is none (frontend#867). */
import { afterEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { myCode } from '#lib/features/players/index.js';
import CodeGate from './code-gate.svelte';

const load = vi.spyOn(myCode, 'load').mockResolvedValue();
const children = createRawSnippet(() => ({ render: () => '<p>Matches</p>' }));

afterEach(async () => {
	await cleanup();
	myCode.reset();
	load.mockClear();
});

it.each([
	['server', 'Something went wrong on our side. Wait a moment, then try again.'],
	['network', 'Check your connection and try again.']
] as const)('words a %s failure, and tries again', async (kind, text) => {
	myCode.status = 'error';
	myCode.errorKind = kind;
	await render(CodeGate, { children });
	await expect.element(page.getByText("We can't load your account.")).toBeVisible();
	await expect.element(page.getByText(text, { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Try again' }).click();
	expect(load).toHaveBeenCalledOnce();
});
