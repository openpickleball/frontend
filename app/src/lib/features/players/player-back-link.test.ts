import { describe, expect, it } from 'vitest';
import { playerBackTarget, type PlayerArrival } from './player-back-link.js';

const paths = { profile: '/profile', players: '/players' };

function arrival(type: string, id: string | null, address = '/'): PlayerArrival {
	return { type, from: id === null ? null : { route: { id }, url: new URL(address, 'http://x') } };
}

describe('playerBackTarget', () => {
	it('goes back to Profile in history after a link from Profile', () => {
		expect(playerBackTarget(arrival('link', '/profile'), paths)).toEqual({
			href: '/profile',
			label: 'Profile',
			back: true
		});
	});

	it('goes back to Players, keeping the search address', () => {
		expect(playerBackTarget(arrival('link', '/players', '/players?q=kit'), paths)).toEqual({
			href: '/players?q=kit',
			label: 'Players',
			back: true
		});
	});

	it('keeps the format and area picked, with the search', () => {
		expect(
			playerBackTarget(
				arrival('link', '/players', '/players?format=singles&area=city&q=kit'),
				paths
			)
		).toEqual({
			href: '/players?format=singles&area=city&q=kit',
			label: 'Players',
			back: true
		});
		expect(
			playerBackTarget(arrival('popstate', '/players', '/players?format=singles'), paths)
		).toEqual({
			href: '/players?format=singles',
			label: 'Players',
			back: false
		});
	});

	it('says Back after a match or another profile', () => {
		expect(playerBackTarget(arrival('link', '/matches/[code]', '/matches/M-1'), paths)).toEqual({
			href: '/matches/M-1',
			label: 'Back',
			back: true
		});
		expect(playerBackTarget(arrival('goto', '/players/[code]', '/players/P-1'), paths)).toEqual({
			href: '/players/P-1',
			label: 'Back',
			back: true
		});
	});

	it('says Back after the Partners page, to that page', () => {
		const address = '/players/P-1/insights/partners';
		expect(
			playerBackTarget(arrival('link', '/players/[code]/insights/partners', address), paths)
		).toEqual({
			href: address,
			label: 'Back',
			back: true
		});
	});

	it('is a plain link, not history, after back or forward', () => {
		expect(playerBackTarget(arrival('popstate', '/profile'), paths).back).toBe(false);
	});

	it('says Players for a shared link, a reload or any other page', () => {
		const players = { href: '/players', label: 'Players', back: false };
		expect(playerBackTarget(arrival('enter', null), paths)).toEqual(players);
		expect(playerBackTarget(arrival('link', '/ratings'), paths)).toEqual(players);
	});
});
