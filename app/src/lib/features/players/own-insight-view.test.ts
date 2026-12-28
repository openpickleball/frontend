import { expect, it } from 'vitest';
import { OwnInsightView } from './own-insight-view.svelte.js';

it('gives its fetch the code of the player it loads, on Try again too', async () => {
	const asked: string[] = [];
	const view = new OwnInsightView(async (...given: string[]) => {
		asked.push(...given);
		return 'answer';
	});
	await view.load('P-AAAA-AAAA');
	await view.load('P-BBBB-BBBB');
	await view.retry();
	await view.load(null);
	expect(asked).toEqual(['P-AAAA-AAAA', 'P-BBBB-BBBB', 'P-BBBB-BBBB']);
});
