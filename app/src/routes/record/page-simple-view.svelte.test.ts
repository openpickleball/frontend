/** The record route picks Simple view's form while Simple view is on (frontend#761). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { simpleView } from '#lib/features/simple-view/index.js';
import Page from './+page.svelte';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
// Each stand-in says which form it is, so the test can tell them apart.
const named = vi.hoisted(() => async (kind: string) => {
	const Stub = (await import('./record-stub.test.svelte')).default;
	return (anchor: unknown, props: Record<string, unknown>) =>
		Stub(anchor as never, { ...props, kind } as never);
});
vi.mock('#lib/features/record-match/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/record-match/index.js')>()),
	RecordMatchForm: await named('Standard')
}));
vi.mock('#lib/features/simple-view/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/simple-view/index.js')>()),
	SimpleRecord: await named('Simple')
}));
vi.mock('#lib/features/players/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/players/index.js')>()),
	OwnCodeGate: (await import('./gate-stub.test.svelte')).default
}));

afterEach(() => {
	simpleView.chosen = false;
});

describe('/record', () => {
	it('is the standard form, under its own title, while Simple view is off', async () => {
		await render(Page);
		await expect.element(page.getByText('Standard form for P-4RWN-8TQ')).toBeVisible();
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Record a match' }))
			.toBeVisible();
		await expect.element(page.getByText(/Simple form/)).not.toBeInTheDocument();
	});

	it('is the Simple form, which brings its own title, while Simple view is on', async () => {
		simpleView.chosen = true;
		await render(Page);
		await expect.element(page.getByText('Simple form for P-4RWN-8TQ')).toBeVisible();
		await expect.element(page.getByRole('heading', { level: 1 })).not.toBeInTheDocument();
	});
});
