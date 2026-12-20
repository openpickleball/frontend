import { toAppError, isAppError, type AppError } from '#lib/api/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import {
	CLUB_FIELDS,
	CLUB_NAME_MAX,
	CLUB_PLACE_MAX,
	ENTER_CLUB_NAME,
	NOT_SAVED,
	type ClubField
} from './copy.js';

/** What a submit came to. `dropped`: another account signed in before the answer, so say nothing. */
export type ClubFormOutcome = 'done' | 'invalid' | 'busy' | 'dropped' | 'refused';

const blank = (): Record<ClubField, string> => ({ name: '', city: '', region: '' });

/** The longest value of each field, as the backend has it. */
export const CLUB_FIELD_MAX: Record<ClubField, number> = {
	name: CLUB_NAME_MAX,
	city: CLUB_PLACE_MAX,
	region: CLUB_PLACE_MAX
};

/**
 * The state of the two club forms, a new club and a change of one. The client check is a
 * convenience: the backend checks every field again and decides who may save.
 */
export class ClubForm {
	values = $state(blank());
	/** The message on each field. Empty when it is fine. */
	errors = $state(blank());
	/** The message for the whole form. Empty when there is none. */
	problem = $state('');
	busy = $state(false);

	/** The first field with a message, to put focus on. */
	get firstError(): ClubField | null {
		return CLUB_FIELDS.find((field) => this.errors[field] !== '') ?? null;
	}

	/** Starts over from these values, with no message. */
	reset(values: Record<ClubField, string> = blank()): void {
		this.values = { ...values };
		this.errors = blank();
		this.problem = '';
	}

	/** The values as they would be sent. */
	get trimmed(): Record<ClubField, string> {
		const { name, city, region } = this.values;
		return { name: name.trim(), city: city.trim(), region: region.trim() };
	}

	/**
	 * Runs `send` with the trimmed values. `explain` words a refusal that is not about a field. An
	 * empty text says that the caller shows it in its own way.
	 */
	async submit(
		send: (values: Record<ClubField, string>) => Promise<unknown>,
		explain: (error: AppError) => string
	): Promise<ClubFormOutcome> {
		if (this.busy) return 'busy';
		const values = this.trimmed;
		this.errors = blank();
		this.problem = '';
		if (values.name === '') {
			this.errors.name = ENTER_CLUB_NAME;
			return 'invalid';
		}
		this.busy = true;
		try {
			await send(values);
			return 'done';
		} catch (cause) {
			if (cause instanceof AccountChanged) return 'dropped';
			this.#refuse(cause, explain);
			return 'refused';
		} finally {
			this.busy = false;
		}
	}

	#refuse(cause: unknown, explain: (error: AppError) => string): void {
		if (!isAppError(cause)) {
			this.problem = NOT_SAVED;
			return;
		}
		const error = toAppError(cause);
		if (error.status !== 422) {
			this.problem = explain(error);
			return;
		}
		const others: string[] = [];
		for (const [name, [message]] of Object.entries(error.fields)) {
			const field = CLUB_FIELDS.find((known) => known === name);
			if (field) this.errors[field] = message ?? '';
			else if (message) others.push(message);
		}
		this.problem = others[0] ?? (this.firstError ? '' : error.message);
	}
}
