/**
 * The record route forgets the fixed copy a Simple send was for (frontend#761), not the one the
 * address names when its answer lands.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';
import { captured } from './record-capture-stub.test.svelte';
import Page from './+page.svelte';

const queue = vi.hoisted(() => ({
	refused: ['refused-1', 'refused-2'].map((id) => ({
		id,
		form: {},
		problem: { kind: 'validation', message: 'Made-up refusal.', fields: {} }
	})),
	remove: vi.fn<(id: string) => Promise<void>>(async () => {})
}));

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/record?fix=refused-2'), state: {} }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));
vi.mock('#lib/features/offline/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/offline/index.js')>()),
	offlineQueue: queue
}));
vi.mock('#lib/features/simple-view/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/simple-view/index.js')>()),
	SimpleRecord: (await import('./record-capture-stub.test.svelte')).default
}));
vi.mock('#lib/features/players/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/players/index.js')>()),
	OwnCodeGate: (await import('./gate-stub.test.svelte')).default
}));

afterEach(() => {
	simpleView.chosen = false;
	queue.remove.mockClear();
	captured.props = null;
});

const RECORDED = buildCode('match', 'REC1111AAAA') as MatchCode;
const result = { match: { code: RECORDED } as unknown as Match };
type Callbacks = {
	onrecorded: (answer: typeof result, fixId?: string) => void;
	onqueued: (fixId?: string) => void;
	onsame: (code: MatchCode, fixId?: string) => unknown;
};

async function open() {
	simpleView.chosen = true;
	const screen = await render(Page);
	await vi.waitFor(() => expect(captured.props).not.toBeNull());
	return { screen, form: captured.props as unknown as Callbacks };
}

describe('the fixed copy a Simple send was for', () => {
	it('goes once that send is recorded, while the address names another fix', async () => {
		const { form } = await open();
		form.onrecorded(result, 'refused-1');
		expect(queue.remove.mock.calls).toEqual([['refused-1']]);
	});

	it('goes once that send is queued, or its match was already there', async () => {
		const { form } = await open();
		form.onqueued('refused-1');
		await form.onsame(RECORDED, 'refused-1');
		expect(queue.remove.mock.calls).toEqual([['refused-1'], ['refused-1']]);
	});

	it('goes when the answer lands after the player left /record', async () => {
		const { screen, form } = await open();
		screen.unmount();
		form.onrecorded(result, 'refused-1');
		expect(queue.remove.mock.calls).toEqual([['refused-1']]);
	});

	it('stays when the send was for no fix', async () => {
		const { form } = await open();
		form.onrecorded(result);
		form.onqueued();
		expect(queue.remove).not.toHaveBeenCalled();
	});
});
