import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { PlaceSearch, type Place } from '#lib/features/places/index.js';
import LocationField from './location-field.svelte';

// Made-up places.
const RIVERBEND: Place = {
	city: 'Riverbend',
	region: 'Ohio',
	country: 'United States',
	label: 'Riverbend, Ohio, United States'
};
const MAPLE: Place = {
	city: 'Maple Hollow',
	region: 'Ontario',
	country: 'Canada',
	label: 'Maple Hollow, Ontario, Canada'
};

const NOTHING_FOUND = 'No cities found. Check the spelling, or clear the field.';

// Five made-up places.
const GROWN: Place[] = ['Ohio', 'Oregon', 'Utah', 'Maine', 'Iowa'].map((region) => ({
	city: 'Rivermoor',
	region,
	country: 'United States',
	label: `Rivermoor, ${region}, United States`
}));

type SearchFn = (text: string, options?: { signal?: AbortSignal }) => Promise<Place[]>;

async function setup(
	options: { answer?: () => Promise<Place[]>; locked?: boolean; error?: string } = {}
) {
	const search = vi.fn<SearchFn>(options.answer ?? (async () => [RIVERBEND, MAPLE]));
	const places = new PlaceSearch({ search, delay: 0 });
	const onchange = vi.fn();
	const screen = await render(LocationField, {
		id: 'signup-city',
		label: 'City (optional)',
		value: { text: '', chosen: null },
		error: options.error ?? '',
		locked: options.locked ?? false,
		places,
		onchange
	});
	const box = screen.getByRole('combobox', { name: 'City (optional)' });
	return { screen, search, box, onchange };
}

describe('LocationField', () => {
	it('is a labelled combobox with no browser autocomplete', async () => {
		const { box } = await setup();
		await expect.element(box).toHaveAttribute('id', 'signup-city');
		await expect.element(box).toHaveAttribute('autocomplete', 'off');
		await expect.element(box).toHaveAttribute('aria-expanded', 'false');
	});

	it('does not search for one character', async () => {
		const { box, search } = await setup();
		await box.fill('R');
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(search).not.toHaveBeenCalled();
	});

	it('lists suggestions from two characters, by label', async () => {
		const { screen, box, search } = await setup();
		await box.fill('Ri');
		await expect
			.element(screen.getByRole('option', { name: 'Riverbend, Ohio, United States' }))
			.toBeVisible();
		await expect
			.element(screen.getByRole('option', { name: 'Maple Hollow, Ontario, Canada' }))
			.toBeVisible();
		expect(search.mock.calls[0]?.[0]).toBe('Ri');
	});

	it('sets the text and the chosen place when a suggestion is picked', async () => {
		const { screen, box, onchange } = await setup();
		await box.fill('Ri');
		await screen.getByRole('option', { name: 'Riverbend, Ohio, United States' }).click();

		await expect.element(box).toHaveValue('Riverbend, Ohio, United States');
		expect(onchange).toHaveBeenLastCalledWith({
			text: 'Riverbend, Ohio, United States',
			chosen: { city: 'Riverbend', region: 'Ohio' }
		});
		await expect.element(box).toHaveAttribute('aria-expanded', 'false');
	});

	it('forgets the chosen place when the text changes', async () => {
		const { screen, box, onchange } = await setup();
		await box.fill('Ri');
		await screen.getByRole('option', { name: 'Riverbend, Ohio, United States' }).click();
		await box.fill('Riverbend, Ohio');
		expect(onchange).toHaveBeenLastCalledWith({ text: 'Riverbend, Ohio', chosen: null });
		await box.fill('');
		expect(onchange).toHaveBeenLastCalledWith({ text: '', chosen: null });
	});

	it('says when the suggestions could not load, in a polite live region', async () => {
		const { screen, box } = await setup({
			answer: async () => {
				throw new Error('offline');
			}
		});
		await box.fill('Ri');
		const status = screen.getByRole('status');
		await expect.element(status).toHaveTextContent("We couldn't load suggestions. Try again.");
		await expect.element(status).toHaveAttribute('aria-live', 'polite');
	});

	it('shows its field error in place of the suggestion message', async () => {
		const { box, screen } = await setup({
			error: 'Choose your city from the list, or clear the field.'
		});
		await expect.element(box).toHaveAttribute('aria-invalid', 'true');
		await expect.element(box).toHaveAttribute('aria-describedby', 'signup-city-error');
		await expect
			.element(screen.getByText('Choose your city from the list, or clear the field.'))
			.toBeVisible();
	});

	it('opens the list above the field when there is no room below', async () => {
		const { screen, box } = await setup();
		Object.assign(screen.container.style, { position: 'fixed', bottom: '0', left: '0' });
		await box.fill('Ri');
		const options = screen.getByRole('option');
		await expect.element(options.first()).toBeInViewport({ ratio: 0.99 });
		await expect.element(options.last()).toBeInViewport({ ratio: 0.99 });
		const list = screen.getByRole('listbox').element().getBoundingClientRect();
		expect(list.bottom).toBeLessThanOrEqual(box.element().getBoundingClientRect().top);
	});

	it('opens the list below the field when there is room', async () => {
		const { screen, box } = await setup();
		Object.assign(screen.container.style, { position: 'fixed', top: '0', left: '0' });
		await box.fill('Ri');
		await expect.element(screen.getByRole('option').last()).toBeInViewport({ ratio: 0.99 });
		const list = screen.getByRole('listbox').element().getBoundingClientRect();
		expect(list.top).toBeGreaterThanOrEqual(box.element().getBoundingClientRect().bottom);
	});

	/**
	 * The field with 70px free below it, and one result showing there. The next search finds five.
	 * Component tests load no stylesheet, so this adds the sizes the app's classes give the list:
	 * the height cap is what can squash a grown list below the field.
	 */
	async function oneResultBelow() {
		let found = [RIVERBEND];
		const field = await setup({ answer: async () => found });
		const { screen, box } = field;
		const sizes = document.createElement('style');
		sizes.textContent = `
			[data-slot='combobox-content'] {
				display: flex;
				flex-direction: column;
				overflow: hidden;
				max-height: var(--bits-combobox-content-available-height);
			}
			[data-combobox-viewport] { overflow-y: auto; }
			[role='option'] { min-height: 44px; }`;
		screen.container.append(sizes);
		Object.assign(screen.container.style, { position: 'fixed', top: '0', left: '0' });
		const top = window.innerHeight - 70 - box.element().getBoundingClientRect().bottom;
		screen.container.style.top = `${top}px`;

		await box.fill('Ri');
		await expect.element(screen.getByRole('option')).toBeInViewport({ ratio: 0.99 });
		const list = screen.getByRole('listbox').element().getBoundingClientRect();
		expect(list.top).toBeGreaterThanOrEqual(box.element().getBoundingClientRect().bottom);
		found = GROWN;
		return field;
	}

	it('moves the list to where the options fit when a search finds more', async () => {
		const { screen, box } = await oneResultBelow();
		await box.fill('Riv');
		for (const { label } of GROWN) {
			await expect
				.element(screen.getByRole('option', { name: label }))
				.toBeInViewport({ ratio: 0.99 });
		}
		const list = screen.getByRole('listbox').element().getBoundingClientRect();
		expect(list.bottom).toBeLessThanOrEqual(box.element().getBoundingClientRect().top);
	});

	it('keeps the keyboard working after the results change', async () => {
		const { screen, box } = await oneResultBelow();
		await box.fill('Riv');
		await expect.element(screen.getByRole('option', { name: GROWN[4].label })).toBeInTheDocument();
		await expect.element(box).toHaveFocus();
		await expect.element(box).toHaveAttribute('aria-expanded', 'true');
		const active = () =>
			document.getElementById(box.element().getAttribute('aria-activedescendant')!);
		await expect.poll(() => active()?.textContent).toBe(GROWN[0].label);
		expect(box.element().getAttribute('aria-controls')).toBe(
			screen.getByRole('listbox').element().id
		);

		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(() => active()?.textContent).toBe(GROWN[1].label);
		await userEvent.keyboard('{Enter}');
		await expect.element(box).toHaveValue(GROWN[1].label);
		await expect.element(box).toHaveAttribute('aria-expanded', 'false');
		await expect.element(box).toHaveFocus();
	});

	/**
	 * Three cities are showing. The player types on, and presses ArrowDown twice while the next
	 * search is out, so the third city is highlighted. Then `next` arrives and they press Enter.
	 */
	async function enterAfterAnswer(next: Place[]) {
		let release: (places: Place[]) => void = () => {};
		const answers = [
			Promise.resolve(GROWN.slice(0, 3)),
			new Promise<Place[]>((resolve) => (release = resolve))
		];
		const { screen, box, search } = await setup({ answer: () => answers.shift()! });
		const highlighted = () =>
			document.getElementById(box.element().getAttribute('aria-activedescendant') ?? '')
				?.textContent;
		await box.fill('Ri');
		await expect.poll(highlighted).toBe(GROWN[0].label);
		await userEvent.keyboard('v');
		await expect.poll(() => search.mock.calls.length).toBe(2);
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect.poll(highlighted).toBe(GROWN[2].label);

		release(next);
		const labels = () =>
			screen
				.getByRole('option')
				.elements()
				.map((option) => option.textContent);
		await expect.poll(labels).toEqual(next.map((place) => place.label));
		// The highlight settles a moment after the new options are in the page.
		await new Promise((resolve) => setTimeout(resolve, 100));
		await userEvent.keyboard('{Enter}');
		return box;
	}

	it('keeps the highlighted city when the next search finds the same ones', async () => {
		const box = await enterAfterAnswer(GROWN.slice(0, 3).map((place) => ({ ...place })));
		await expect.element(box).toHaveValue(GROWN[2].label);
	});

	it('keeps the highlighted city when the next search finds others too', async () => {
		const box = await enterAfterAnswer([MAPLE, GROWN[3], GROWN[4], GROWN[2], RIVERBEND]);
		await expect.element(box).toHaveValue(GROWN[2].label);
	});

	it('highlights the first city when the highlighted one is gone', async () => {
		const box = await enterAfterAnswer([MAPLE, GROWN[0], GROWN[4], RIVERBEND]);
		await expect.element(box).toHaveValue(MAPLE.label);
	});

	/** A made-up city, by name. */
	const town = (city: string): Place => ({
		city,
		region: 'Ohio',
		country: 'United States',
		label: `${city}, Ohio, United States`
	});
	const DORMER = town('Dormer');
	const DORFIELD = town('Dorfield');
	const DORVALE = town('Dorvale');
	const DORWICK = town('Dorwick');

	/**
	 * Four cities are showing. The player types on, then moves the highlight down `arrows` times
	 * while the next search is out (typing itself goes back to the first city). The answer holds
	 * only `kept`, which are in the list already, without the highlighted city.
	 */
	async function dropHighlighted({ arrows, kept }: { arrows: number; kept: Place[] }) {
		const shown = [DORMER, DORFIELD, DORVALE, DORWICK];
		let release: (places: Place[]) => void = () => {};
		const answers = [
			Promise.resolve(shown),
			new Promise<Place[]>((resolve) => (release = resolve))
		];
		const { screen, box, search } = await setup({ answer: () => answers.shift()! });
		const active = () =>
			document.getElementById(box.element().getAttribute('aria-activedescendant') ?? '');
		const highlighted = () => active()?.textContent;
		await box.fill('Dor');
		await expect.poll(highlighted).toBe(DORMER.label);
		await userEvent.keyboard('v');
		await expect.poll(() => search.mock.calls.length).toBe(2);
		for (let i = 1; i <= arrows; i += 1) {
			await userEvent.keyboard('{ArrowDown}');
			await expect.poll(highlighted).toBe(shown[i].label);
		}

		release(kept);
		await expect.poll(() => screen.getByRole('option').elements().length).toBe(kept.length);
		await expect.poll(highlighted).toBe(kept[0].label);
		expect(active()?.hasAttribute('data-highlighted')).toBe(true);
		return { box, highlighted };
	}

	it('highlights the one city left when the highlighted one is dropped', async () => {
		const { box } = await dropHighlighted({ arrows: 0, kept: [DORVALE] });
		await userEvent.keyboard('{Enter}');
		await expect.element(box).toHaveValue(DORVALE.label);
	});

	it('highlights the first of the cities left, and the arrow keys go on from there', async () => {
		const { box, highlighted } = await dropHighlighted({ arrows: 0, kept: [DORFIELD, DORWICK] });
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(highlighted).toBe(DORWICK.label);
		await userEvent.keyboard('{Enter}');
		await expect.element(box).toHaveValue(DORWICK.label);
	});

	it('highlights the first city when one reached with the arrow keys is dropped', async () => {
		const { box } = await dropHighlighted({ arrows: 2, kept: [DORMER, DORFIELD, DORWICK] });
		await userEvent.keyboard('{Enter}');
		await expect.element(box).toHaveValue(DORMER.label);
	});

	it('goes back to the first city when the dropped one was scrolled to', async () => {
		// Component tests load no stylesheet. These sizes make a list that must scroll.
		const sizes = document.createElement('style');
		sizes.textContent = `
			[data-combobox-viewport] { max-height: 100px; overflow-y: auto; }
			[role='option'] { height: 44px; }`;
		document.head.append(sizes);
		try {
			const { box } = await dropHighlighted({ arrows: 3, kept: [DORMER, DORFIELD, DORVALE] });
			await expect
				.poll(() => document.querySelector('[data-combobox-viewport]')?.scrollTop)
				.toBe(0);
			await userEvent.keyboard('{Enter}');
			await expect.element(box).toHaveValue(DORMER.label);
		} finally {
			sizes.remove();
		}
	});

	it('says when no city matches, under the field and in the polite live region', async () => {
		const { screen, box } = await setup({ answer: async () => [] });
		await box.fill('zzzz');
		const status = screen.getByRole('status');
		await expect.element(status).toHaveTextContent(NOTHING_FOUND);
		await expect.element(status).toHaveAttribute('aria-live', 'polite');
		// The line under the field is for the eye: the live region already says it.
		const line = screen.container.querySelector('p[aria-hidden="true"]');
		expect(line?.textContent).toBe(NOTHING_FOUND);

		await box.fill('');
		await expect.poll(() => status.element().textContent).toBe('');
		expect(screen.container.querySelector('p[aria-hidden="true"]')).toBeNull();
	});

	it('drops the no match message when the field is locked', async () => {
		const { screen, box } = await setup({ answer: async () => [] });
		await box.fill('zzzz');
		const status = screen.getByRole('status');
		await expect.element(status).toHaveTextContent(NOTHING_FOUND);
		await screen.rerender({ locked: true });
		await expect.poll(() => status.element().textContent).toBe('');
	});

	it('shows a field error in place of the no match message', async () => {
		const { screen, box } = await setup({ answer: async () => [] });
		await box.fill('zzzz');
		const status = screen.getByRole('status');
		await expect.element(status).toHaveTextContent(NOTHING_FOUND);
		await screen.rerender({ error: 'Choose your city from the list, or clear the field.' });
		await expect.poll(() => status.element().textContent).toBe('');
		await expect.element(screen.getByText(NOTHING_FOUND)).not.toBeInTheDocument();
	});

	it('never searches while locked', async () => {
		const { box, search } = await setup({ locked: true });
		await expect.element(box).toBeDisabled();
		// Even text set from outside does not start a search.
		(box.element() as HTMLInputElement).value = 'Riverbend';
		box.element().dispatchEvent(new Event('input', { bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(search).not.toHaveBeenCalled();
	});
});
