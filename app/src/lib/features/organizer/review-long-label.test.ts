/** The backend takes an event label of 200 characters, so the review shows all of one. */
import { expect, it } from 'vitest';
import { reviewGroups, reviewRows } from './review-rows.js';
import { csvOf, line, previewOf } from './review-testing.js';

const headings = (...labels: string[]) => {
	const text = csvOf(...labels.map((event) => line({ event })));
	const { rows } = reviewRows(text, previewOf(...labels.map(() => ({}))));
	return reviewGroups(rows).map((group) => group.label);
};

it('tells two labels of 200 characters apart by their last one', () => {
	const labels = ['A', 'B'].map((last) => 'L'.repeat(199) + last);
	expect(headings(...labels)).toEqual(labels);
});

it('cuts a longer one', () => {
	expect(headings('L'.repeat(201))).toEqual([`${'L'.repeat(200)}…`]);
});
