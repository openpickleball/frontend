import { describe, expect, it, vi } from 'vitest';
import {
	SIMPLE_VIEW_NOTE_STORAGE_KEY,
	SIMPLE_VIEW_STORAGE_KEY,
	SimpleView,
	type SimpleViewDevice
} from './simple-view.svelte.js';

/** A made-up device: storage in memory, and a record of where the store went. */
function device(stored: Record<string, string> = {}, here = '/') {
	const items = new Map(Object.entries(stored));
	const storage = {
		getItem: (name: string) => items.get(name) ?? null,
		setItem: (name: string, value: string) => void items.set(name, value),
		removeItem: (name: string) => void items.delete(name)
	};
	const open = vi.fn<SimpleViewDevice['open']>(async () => {});
	const deps: SimpleViewDevice = { storage: () => storage, offered: true, open, here: () => here };
	return { items, open, deps };
}

/** Storage that refuses every call, as a browser with storage blocked does. */
const blocked = {
	getItem: () => {
		throw new DOMException('blocked', 'SecurityError');
	},
	setItem: () => {
		throw new DOMException('blocked', 'SecurityError');
	},
	removeItem: () => {
		throw new DOMException('blocked', 'SecurityError');
	}
};

describe('the Simple view choice', () => {
	it('is off with nothing stored', () => {
		const { deps } = device();
		const view = new SimpleView(deps);
		expect(view.chosen).toBe(false);
		expect(view.active).toBe(false);
	});

	it('is on when the device holds simple-view = on, as after a reload', () => {
		const { deps } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'on' });
		expect(new SimpleView(deps).active).toBe(true);
	});

	it('is off for any other stored value', () => {
		const { deps } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'yes' });
		expect(new SimpleView(deps).active).toBe(false);
	});

	it('is not active where it is not offered, even with on stored', () => {
		const { deps } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'on' });
		const view = new SimpleView({ ...deps, offered: false });
		expect(view.chosen).toBe(true);
		expect(view.active).toBe(false);
	});

	it('does not turn on where it is not offered, and stores nothing', async () => {
		const { deps, items, open } = device();
		const view = new SimpleView({ ...deps, offered: false });
		await view.turnOn();
		expect(view.chosen).toBe(false);
		expect(items.has(SIMPLE_VIEW_STORAGE_KEY)).toBe(false);
		expect(open).not.toHaveBeenCalled();
	});

	it('turns on: stores on and opens the Simple view is on page', async () => {
		const { deps, items, open } = device();
		const view = new SimpleView(deps);
		await view.turnOn();
		expect(items.get(SIMPLE_VIEW_STORAGE_KEY)).toBe('on');
		expect(view.active).toBe(true);
		expect(open).toHaveBeenCalledExactlyOnceWith('/simple-view');
		// A reload reads it back.
		expect(new SimpleView(deps).active).toBe(true);
	});

	it('turns off: removes the name, leaves the note and goes to Settings', async () => {
		const { deps, items, open } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'on' }, '/players');
		const view = new SimpleView(deps);
		await view.turnOff();
		expect(items.has(SIMPLE_VIEW_STORAGE_KEY)).toBe(false);
		expect(view.active).toBe(false);
		expect(view.offNote).toBe(true);
		expect(open).toHaveBeenCalledExactlyOnceWith('/settings');
		expect(new SimpleView(deps).active).toBe(false);
	});

	it('turns off on Settings without opening it again', async () => {
		const { deps, open } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'on' }, '/settings');
		const view = new SimpleView(deps);
		await view.turnOff();
		expect(view.offNote).toBe(true);
		expect(open).not.toHaveBeenCalled();
	});

	it('still changes the view for the visit when storage is blocked', async () => {
		const { deps } = device();
		const view = new SimpleView({ ...deps, storage: () => blocked });
		expect(view.active).toBe(false);
		await view.turnOn();
		expect(view.active).toBe(true);
		await view.turnOff();
		expect(view.active).toBe(false);
	});

	it('is off where there is no storage at all', () => {
		const { deps } = device();
		expect(new SimpleView({ ...deps, storage: () => null }).active).toBe(false);
	});
});

describe('the note on the standard Home', () => {
	it('shows with nothing stored', () => {
		const { deps } = device();
		expect(new SimpleView(deps).noteShown).toBe(true);
	});

	it('is gone for good once dismissed: stores dismissed, read again after a reload', () => {
		const { deps, items } = device();
		const view = new SimpleView(deps);
		view.dismissNote();
		expect(view.noteShown).toBe(false);
		expect(items.get(SIMPLE_VIEW_NOTE_STORAGE_KEY)).toBe('dismissed');
		expect(new SimpleView(deps).noteShown).toBe(false);
	});

	it('shows for any other stored value', () => {
		const { deps } = device({ [SIMPLE_VIEW_NOTE_STORAGE_KEY]: 'later' });
		expect(new SimpleView(deps).noteShown).toBe(true);
	});

	it('does not show while Simple view is on', () => {
		const { deps } = device({ [SIMPLE_VIEW_STORAGE_KEY]: 'on' });
		expect(new SimpleView(deps).noteShown).toBe(false);
	});

	it('does not show where Simple view is not offered', () => {
		const { deps } = device();
		expect(new SimpleView({ ...deps, offered: false }).noteShown).toBe(false);
	});

	it('does not come back after Simple view is turned on, then off', async () => {
		const { deps, items } = device();
		const view = new SimpleView(deps);
		await view.turnOn();
		expect(items.get(SIMPLE_VIEW_NOTE_STORAGE_KEY)).toBe('dismissed');
		await view.turnOff();
		expect(view.noteShown).toBe(false);
		expect(new SimpleView(deps).noteShown).toBe(false);
	});

	it('hides for the visit when storage is blocked, and nothing throws', () => {
		const { deps } = device();
		const view = new SimpleView({ ...deps, storage: () => blocked });
		expect(view.noteShown).toBe(true);
		expect(() => view.dismissNote()).not.toThrow();
		expect(view.noteShown).toBe(false);
		// Opened again, the blocked device has nothing stored: the note shows.
		expect(new SimpleView({ ...deps, storage: () => blocked }).noteShown).toBe(true);
	});

	it('shows where there is no storage at all, and hides for the visit', () => {
		const { deps } = device();
		const view = new SimpleView({ ...deps, storage: () => null });
		expect(view.noteShown).toBe(true);
		view.dismissNote();
		expect(view.noteShown).toBe(false);
	});
});
