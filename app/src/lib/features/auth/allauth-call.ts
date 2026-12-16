/**
 * Helpers every auth call uses: wait for a call, and throw its failure as an `AppError`.
 */
import { toAppError } from '#lib/api/index.js';

export type Settled = { data?: unknown; error?: unknown; response: Response };

/** Await a call. A rejected fetch becomes a `network` AppError. */
export async function settle(call: Promise<Settled>): Promise<Settled> {
	try {
		return await call;
	} catch (cause) {
		throw toAppError(cause);
	}
}

export function fail(result: Settled): never {
	throw toAppError(result.error, result.response);
}
