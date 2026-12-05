import { describe, expect, it } from 'vitest';
import { AREA_BUDGET, areaControl, areaFor, areaName, usableArea } from './area.js';
import { EVERYWHERE } from './rankings.js';

const at = (region: string, city: string) => ({ region, city });

describe('areaControl', () => {
	it('is no picker when the player has no region, even with a city', () => {
		expect(areaControl(at('', ''))).toEqual({ kind: 'none' });
		expect(areaControl(at('  ', 'Zorvale'))).toEqual({ kind: 'none' });
	});

	it('is a segmented control for short names: Everywhere, the region, then the city', () => {
		expect(areaControl(at('Ohio', 'Reno'))).toEqual({
			kind: 'segmented',
			options: [
				{ value: 'everywhere', label: 'Everywhere' },
				{ value: 'region', label: 'Ohio' },
				{ value: 'city', label: 'Reno' }
			]
		});
	});

	it('has no city choice when the player has no city', () => {
		const control = areaControl(at('North Fen', ''));
		if (control.kind === 'none') throw new Error('expected a picker');
		expect(control.options.map((option) => option.value)).toEqual(['everywhere', 'region']);
	});

	it('switches to a select once the names pass the budget', () => {
		expect(AREA_BUDGET).toEqual({ 2: 25, 3: 20 });
		// "Everywhere" is 10, so a region and city may add 10 more.
		expect(areaControl(at('Ohio', 'Reno!!')).kind).toBe('segmented');
		expect(areaControl(at('Ohio', 'Reno!!!')).kind).toBe('select');
		expect(areaControl(at('Quenmarch', 'Zorvale')).kind).toBe('select');
		// With no city, a region may have 15.
		expect(areaControl(at('A'.repeat(15), '')).kind).toBe('segmented');
		expect(areaControl(at('A'.repeat(16), '')).kind).toBe('select');
	});

	it('counts characters, not the spaces at each end', () => {
		expect(areaControl(at('  Ohio  ', ' Reno ')).kind).toBe('segmented');
		expect(areaControl(at('Ōhiō', 'Rēnō')).kind).toBe('segmented');
	});
});

describe('usableArea', () => {
	it('keeps a choice the place allows', () => {
		expect(usableArea('region', at('Quenmarch', ''))).toBe('region');
		expect(usableArea('city', at('Quenmarch', 'Zorvale'))).toBe('city');
	});

	it('reads a choice the place does not allow as everywhere', () => {
		expect(usableArea('region', at('', ''))).toBe('everywhere');
		expect(usableArea('city', at('', 'Zorvale'))).toBe('everywhere');
		expect(usableArea('city', at('Quenmarch', ''))).toBe('everywhere');
	});
});

describe('areaFor', () => {
	it('asks for everywhere, the region, or the city with its region, as the backend gave them', () => {
		const place = at(' Quenmarch ', 'Zorvale ');
		expect(areaFor('everywhere', place)).toBe(EVERYWHERE);
		expect(areaFor('region', place)).toEqual({ region: ' Quenmarch ', city: '' });
		expect(areaFor('city', place)).toEqual({ region: ' Quenmarch ', city: 'Zorvale ' });
	});

	it('never asks for a city alone', () => {
		expect(areaFor('city', at('', 'Zorvale'))).toBe(EVERYWHERE);
		expect(areaFor('city', at('Quenmarch', ''))).toBe(EVERYWHERE);
	});
});

describe('areaName', () => {
	it('names the city, else the region, else nothing', () => {
		expect(areaName(at('Quenmarch', 'Zorvale'))).toBe('Zorvale');
		expect(areaName(at('Quenmarch', ''))).toBe('Quenmarch');
		expect(areaName(EVERYWHERE)).toBeNull();
	});
});
