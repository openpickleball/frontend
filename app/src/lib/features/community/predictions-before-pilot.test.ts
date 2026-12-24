import { expect, it } from 'vitest';
import { PREDICTIONS_LABEL, PREDICTIONS_LABEL_TEXT } from './predictions.js';

// Until the pilot opens the prediction results have the badge's own words (frontend#911).
it('labels the prediction results like every other section before the pilot', () => {
	expect([PREDICTIONS_LABEL, PREDICTIONS_LABEL_TEXT]).toEqual([
		'Demonstration',
		'These numbers are for trying things out while the rating method is being built.'
	]);
});
