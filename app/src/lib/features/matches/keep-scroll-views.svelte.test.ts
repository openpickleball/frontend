/**
 * Home keeps its scroll position per view (frontend#759): a position from Simple Home is never
 * applied to the standard Home, nor the reverse. Such an entry opens at the top instead.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import { snapshot } from '$app/navigation';
import { keepScroll } from './keep-scroll.svelte.js';

vi.mock('$app/navigation', () => ({ snapshot: vi.fn() }));

type Options = { capture: () => unknown; restore: (value: unknown) => void };

let scrollTo: ReturnType<typeof vi.spyOn>;
const state = $state({ ready: false, kept: true });
let options: Options;
let cleanup: () => void;

beforeEach(() => {
	vi.mocked(snapshot).mockImplementation((given) => {
		options = given as unknown as Options;
	});
	scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
	state.ready = false;
	state.kept = true;
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

function start() {
	cleanup = $effect.root(() =>
		keepScroll(
			'test',
			() => state.ready,
			() => state.kept
		)
	);
	flushSync();
}

describe('keepScroll with keep', () => {
	it('captures no position while keep is false', () => {
		state.kept = false;
		start();
		expect(options.capture()).toBeNull();
	});

	it('opens at the top for an entry with no position', () => {
		start();
		options.restore(null);
		state.ready = true;
		flushSync();
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'instant' });
	});

	it('opens at the top, not at the kept position, while keep is false', () => {
		state.kept = false;
		start();
		options.restore(640);
		state.ready = true;
		flushSync();
		expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'instant' });
	});
});
