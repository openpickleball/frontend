/** What `keepPlace` does to the page's scroll when something above a section changes its height. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { keepPlace } from './keep-place.js';

let above: HTMLElement;
let section: HTMLElement;
let field: HTMLInputElement;
let below: HTMLElement;
let stop: () => void;

const frames = async (count = 3) => {
	for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
};
const block = (tag: string, height: number) => {
	const element = document.createElement(tag);
	element.style.height = `${height}px`;
	return document.body.appendChild(element);
};
const top = () => section.getBoundingClientRect().top;

beforeEach(async () => {
	document.body.style.margin = '0';
	above = block('div', 500);
	section = block('section', 2000);
	section.tabIndex = -1;
	field = section.appendChild(document.createElement('input'));
	below = block('div', 2000);
	stop = keepPlace(section);
	scrollTo(0, 0);
	await frames();
});
afterEach(() => {
	stop();
	for (const element of [above, section, below]) element.remove();
	scrollTo(0, 0);
});

it('scrolls by as much as the section moved, once, while focus is in it', async () => {
	section.scrollIntoView();
	section.focus({ preventScroll: true });
	await frames();
	for (const height of [1500, 1200, 3000]) {
		above.style.height = `${height}px`;
		await frames();
		expect(top()).toBeCloseTo(0, 0);
	}
});

it('does so at the very top of the page too, where a browser keeps no place', async () => {
	field.focus({ preventScroll: true });
	await frames();
	expect(scrollY).toBe(0);
	const before = top();
	above.style.height = '1500px';
	await frames();
	expect(top()).toBeCloseTo(before, 0);
});

it('counts the scroll the browser has to make when the page gets shorter', async () => {
	below.style.height = '0px';
	section.focus({ preventScroll: true });
	scrollTo(0, document.documentElement.scrollHeight);
	await frames();
	const before = top();
	above.style.height = '300px';
	await frames();
	expect(top()).toBeCloseTo(before, 0);
});

it('keeps the place of a reader who scrolled on in the section', async () => {
	section.scrollIntoView();
	section.focus({ preventScroll: true });
	await frames();
	scrollBy(0, 700);
	await frames();
	above.style.height = '1500px';
	await frames();
	expect(top()).toBeCloseTo(-700, 0);
});

it('leaves a reader alone who scrolled back up to what is above', async () => {
	above.style.height = `${innerHeight}px`;
	section.scrollIntoView();
	section.focus({ preventScroll: true });
	await frames();
	scrollTo(0, 100);
	await frames();
	above.style.height = '3000px';
	await frames();
	expect(scrollY).toBe(100);
});

it('leaves the page alone while focus is somewhere else, and after it stops', async () => {
	const other = above.appendChild(document.createElement('button'));
	section.focus({ preventScroll: true });
	other.focus({ preventScroll: true });
	await frames();
	above.style.height = '1500px';
	await frames();
	expect(scrollY).toBe(0);

	section.focus({ preventScroll: true });
	await frames();
	stop();
	above.style.height = '2500px';
	await frames();
	expect(scrollY).toBe(0);
	expect(document.documentElement.style.overflowAnchor).toBe('');
});
