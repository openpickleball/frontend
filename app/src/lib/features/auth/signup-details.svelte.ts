import { tick } from 'svelte';
import { signupAgeSchema, type SignupAgeInput } from '#lib/domain/index.js';
import type { createAuthForm } from './form.svelte.js';
import { asAppError, issueMessages, serverMessages } from './forms.js';
import { checkSignupAge } from './services.js';

/** The details screen's fields, in page order. Focus goes to the first one with an error. */
export const DETAILS_FIELDS = [
	'birth_month',
	'birth_year',
	'gender_division',
	'first_name',
	'last_name',
	'city',
	'estimated_rating',
	'accepted_terms',
	'accepted_privacy'
];
export const BIRTH_FIELDS = ['birth_month', 'birth_year'];

/**
 * The age check that opens the rest of the details, in email sign-up and when a sign-up with a
 * provider is finished. `values` gives the form's values as they are now.
 */
export function createAgeCheck(
	form: ReturnType<typeof createAuthForm>,
	values: () => SignupAgeInput
) {
	/**
	 * Whether the backend's age check passed for the birth month and year shown. A convenience
	 * that unlocks the rest of the form: the backend checks the age again on sign-up.
	 */
	let passed = $state(false);
	let busy = $state(false);

	return {
		get passed() {
			return passed;
		},
		get busy() {
			return busy;
		},
		/** Unlock the birth fields, to fix one. */
		unlock() {
			passed = false;
		},
		async check() {
			if (busy) return;
			form.problem = null;
			const parsed = signupAgeSchema.safeParse(values());
			if (!parsed.success) {
				form.showFields(issueMessages(parsed.error.issues));
				return;
			}
			busy = true;
			try {
				await checkSignupAge(parsed.data);
				form.showFields({});
				// Only the values that were checked unlock the rest.
				const now = signupAgeSchema.safeParse(values());
				passed =
					now.success &&
					now.data.birth_month === parsed.data.birth_month &&
					now.data.birth_year === parsed.data.birth_year;
				if (!passed) return;
				await tick();
				document.getElementById('signup-gender_division')?.focus();
			} catch (cause) {
				const error = asAppError(cause);
				const fields = serverMessages(error);
				if (BIRTH_FIELDS.some((name) => fields[name])) {
					form.showFields(fields);
				} else {
					// The client checks passed, so an older field message no longer holds. A refusal has
					// no field: its fixed message goes in the form alert.
					form.showFields({});
					form.problem = { title: error.message };
				}
			} finally {
				busy = false;
			}
		},
		/** Change: open the birth fields again. */
		async change() {
			passed = false;
			form.problem = null;
			await tick();
			document.getElementById('signup-birth_month')?.focus();
		}
	};
}
