import { describe, expect, it } from 'vitest';
import { AREA_BUDGET, areaChoices, areaFor } from './area.js';

describe('areaChoices', () => {
	it('leaves the control out with no region, even with a city', () => {
		expect(areaChoices('', '')).toEqual({ kind: 'none' });
		expect(areaChoices('  ', 'Zorvale')).toEqual({ kind: 'none' });
	});

	it('is a segmented control for short names, Everywhere first', () => {
		expect(areaChoices('Ohio', 'Reno')).toEqual({
			kind: 'segmented',
			options: [
				{ value: 'everywhere', label: 'Everywhere' },
				{ value: 'region', label: 'Ohio' },
				{ value: 'city', label: 'Reno' }
			]
		});
	});

	it('has no city choice when the player has no city', () => {
		const choices = areaChoices('North Fen', '');
		expect(choices.kind).toBe('segmented');
		if (choices.kind === 'none') throw new Error('expected options');
		expect(choices.options.map((option) => option.value)).toEqual(['everywhere', 'region']);
	});

	it('is a select when the names pass the budget', () => {
		// "Everywhere" is 10, so the region and city may add 10 more.
		expect(areaChoices('Quenmarch', 'Zorvale').kind).toBe('select');
		expect(areaChoices('Ohio', 'Reno!!').kind).toBe('segmented');
		expect(areaChoices('Ohio', 'Reno!!!').kind).toBe('select');
		expect(areaChoices('Ohio', 'Reno').kind).toBe('segmented');
		expect(areaChoices('A'.repeat(16), '').kind).toBe('segmented');
		expect(areaChoices('A'.repeat(17), '').kind).toBe('select');
		expect(AREA_BUDGET).toEqual({ 2: 26, 3: 20 });
	});

	it('counts the labels without the spaces at each end', () => {
		expect(areaChoices('  Ohio  ', ' Reno ').kind).toBe('segmented');
	});
});

describe('areaFor', () => {
	it('asks for no area, the region, or the city with its region', () => {
		expect(areaFor('everywhere', 'Texas', 'Austin')).toBeNull();
		expect(areaFor('region', ' Texas ', 'Austin')).toEqual({ region: 'Texas' });
		expect(areaFor('city', 'Texas', ' Austin ')).toEqual({ region: 'Texas', city: 'Austin' });
	});

	it('never sends a city alone', () => {
		expect(areaFor('city', 'Texas', '')).toBeNull();
	});
});
