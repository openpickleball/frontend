/** The form's question when the same teams already have a match that day (frontend#783). */
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode, type PlayerCode } from '#lib/domain/index.js';
import { RecordForm, type QueueFn } from './form.svelte.js';
import type { SubmitAnswer, SubmitOptions } from './service.js';

// Made-up players.
const codeOf = (random: string) => buildCode('player', random) as PlayerCode;
const [own, oren, bea, kit, rosa] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111', 'WNN1111'].map(
	codeOf
);
const FIRST = buildCode('match', 'MAT1111AAAA') as MatchCode;
const SECOND = buildCode('match', 'MAT1111BBBB') as MatchCode;
const earlier = (code: MatchCode) => ({ code }) as Match;

function filled(): RecordForm {
	const form = new RecordForm(own);
	form.partner.code = oren;
	form.opponents[0].code = bea;
	form.opponents[1].code = kit;
	form.games[0] = { a: '11', b: '7' };
	return form;
}

const failed = (kind: AppError['kind'], status: number | null) =>
	new AppError({ kind, status, code: 'x', message: 'A made-up failure.', fields: {} });

/** A service that gives these answers in turn, and keeps what it was asked to name. */
function service(...answers: (SubmitAnswer | AppError)[]) {
	const named: (readonly string[] | undefined)[] = [];
	const submit = vi.fn(
		async (_input: unknown, _own: unknown, options?: SubmitOptions): Promise<SubmitAnswer> => {
			named.push(options?.separateFrom);
			const answer = answers.shift();
			if (!answer) throw new Error('no answer left');
			if (answer instanceof AppError) throw answer;
			return answer;
		}
	);
	return { submit, named };
}
const recorded: SubmitAnswer = { match: earlier(SECOND) };

describe('RecordForm asking whether the same teams played again', () => {
	it('asks, and names nothing before an answer', async () => {
		const form = filled();
		const { submit, named } = service({ ask: [earlier(FIRST)] });
		expect(await form.send(submit)).toBeNull();
		expect(form.question?.map((m) => m.code)).toEqual([FIRST]);
		expect(form.failure).toBeNull();
		expect(form.sending).toBe(false);
		expect(form.named).toEqual([]);
		expect(named).toEqual([[]]);
	});

	it('Yes names the matches it showed and sends', async () => {
		const form = filled();
		const { submit, named } = service({ ask: [earlier(FIRST), earlier(SECOND)] }, recorded);
		await form.send(submit);
		expect(await form.answerAgain(submit)).toEqual(recorded);
		expect(named).toEqual([[], [FIRST, SECOND]]);
		expect(form.question).toBeNull();
	});

	it('asks again about another match, and then names both', async () => {
		const form = filled();
		const { submit, named } = service(
			{ ask: [earlier(FIRST)] },
			{ ask: [earlier(SECOND)] },
			recorded
		);
		await form.send(submit);
		expect(await form.answerAgain(submit)).toBeNull();
		expect(form.question?.map((m) => m.code)).toEqual([SECOND]);
		await form.answerAgain(submit);
		expect(named).toEqual([[], [FIRST], [FIRST, SECOND]]);
	});

	it('keeps the named matches for a retry after a failed send', async () => {
		const form = filled();
		const { submit, named } = service({ ask: [earlier(FIRST)] }, failed('server', 500), recorded);
		await form.send(submit);
		await form.answerAgain(submit);
		expect(form.failure?.kind).toBe('other');
		expect(form.question).toBeNull();
		await form.send(submit);
		expect(named).toEqual([[], [FIRST], [FIRST]]);
	});

	it.each<[string, (form: RecordForm) => void]>([
		['a team', (form) => (form.opponents[1].code = rosa)],
		['the date', (form) => (form.playedOn = earlierDay(form.playedOn))],
		['the format', (form) => (form.format = 'singles')]
	])('drops the named matches when %s changes', async (_, change) => {
		const form = filled();
		const { submit, named } = service({ ask: [earlier(FIRST)] }, failed('server', 500), recorded);
		await form.send(submit);
		await form.answerAgain(submit);
		change(form);
		expect(form.named).toEqual([]);
		await form.send(submit);
		expect(named.at(-1)).toEqual([]);
	});

	it('keeps the named matches when only a score changes', async () => {
		const form = filled();
		const { submit } = service({ ask: [earlier(FIRST)] }, failed('server', 500));
		await form.send(submit);
		await form.answerAgain(submit);
		form.games[0] = { a: '11', b: '2' };
		expect(form.named).toEqual([FIRST]);
	});

	it('hides the question once anything in the form changes, and Yes then does nothing', async () => {
		const form = filled();
		const { submit } = service({ ask: [earlier(FIRST)] });
		await form.send(submit);
		form.games[0] = { a: '11', b: '2' };
		expect(form.question).toBeNull();
		expect(form.sameMatchCode).toBeNull();
		expect(await form.answerAgain(submit)).toBeNull();
		expect(submit).toHaveBeenCalledTimes(1);
		expect(form.named).toEqual([]);
	});

	it('sends once for a double press', async () => {
		const form = filled();
		const { submit } = service({ ask: [earlier(FIRST)] }, recorded, recorded);
		await form.send(submit);
		const answers = await Promise.all([form.answerAgain(submit), form.answerAgain(submit)]);
		expect(answers).toEqual([recorded, null]);
		expect(submit).toHaveBeenCalledTimes(2);
	});

	it('gives the first match, the one to open, when the player says it is the same', async () => {
		const form = filled();
		await form.send(service({ ask: [earlier(SECOND), earlier(FIRST)] }).submit);
		expect(form.sameMatchCode).toBe(SECOND);
	});

	it('queues the match with what was named when the connection goes', async () => {
		const form = filled();
		const queue = vi.fn<QueueFn>(async () => {});
		const { submit } = service({ ask: [earlier(FIRST)] }, failed('network', null));
		await form.send(submit, queue);
		expect(await form.answerAgain(submit, queue)).toBe('queued');
		expect(queue.mock.calls[0][3]).toEqual([FIRST]);
	});

	it('never names anything for a correction, a settle or an organizer', async () => {
		const dates = { min: '2000-01-01', max: '2999-01-01', message: '' };
		for (const options of [
			{ correcting: true },
			{ settling: true },
			{ organizer: { asksReason: false, dates } }
		]) {
			const form = new RecordForm(own, options);
			form.first.code = own;
			form.partner.code = oren;
			form.opponents[0].code = bea;
			form.opponents[1].code = kit;
			form.games[0] = { a: '11', b: '7' };
			form.reason = 'A made-up reason.';
			const { submit, named } = service(recorded);
			await form.send(submit);
			expect(named).toEqual([undefined]);
		}
	});
});

/** The day before, as `YYYY-MM-DD`. */
function earlierDay(day: string): string {
	const date = new Date(`${day}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() - 1);
	return date.toISOString().slice(0, 10);
}
