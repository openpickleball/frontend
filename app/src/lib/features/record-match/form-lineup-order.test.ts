/**
 * The matches a player said were others belong to who played and when (frontend#783). Swapping two
 * partners is the same lineup, but the form dropped the named matches then. Made-up players.
 */
import { expect, it, vi } from 'vitest';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { RecordForm } from './form.svelte.js';
import type { SubmitAnswer } from './service.js';

const codeOf = (random: string) => buildCode('player', random) as PlayerCode;
const [own, oren, bea, kit] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111'].map(codeOf);
const FIRST = buildCode('match', 'MAT1111AAAA') as MatchCode;

it('keeps the named matches when two players of a team change places', async () => {
	const form = new RecordForm(own);
	form.partner.code = oren;
	form.opponents[0].code = bea;
	form.opponents[1].code = kit;
	form.games[0] = { a: '11', b: '7' };
	const answers: SubmitAnswer[] = [{ ask: [{ code: FIRST } as Match] }];
	const submit = vi.fn(async () => {
		const answer = answers.shift();
		if (!answer) throw new Error('no answer left');
		return answer;
	});
	await form.send(submit);
	await form.answerAgain(submit).catch(() => null);
	expect(form.named).toEqual([FIRST]);

	form.opponents[0].code = kit;
	form.opponents[1].code = bea;
	expect(form.named).toEqual([FIRST]);
});
