import { describe, expect, it } from 'vitest';
import { areaControl, areaFor, areaName, usableArea } from './area.js';
import { EVERYWHERE } from './rankings.js';

const at = (region: string, city: string) => ({ region, city });

describe('areaControl', () => {
	it('is no picker when the player has no region, even with a city', () => {
		expect(areaControl(at('', ''))).toEqual({ kind: 'none' });
		expect(areaControl(at('  ', 'Zorvale'))).toEqual({ kind: 'none' });
	});

	it('is a select: Everywhere, the region, then the city', () => {
		expect(areaControl(at('Ohio', 'Reno'))).toEqual({
			kind: 'select',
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
