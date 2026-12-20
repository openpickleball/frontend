<script lang="ts">
	import { resolve } from '$app/paths';
	import { invalidateAll } from '$app/navigation';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { tick } from 'svelte';
	import { reauthFlowsOf, toAppError } from '#lib/api/index.js';
	import { PASSWORD_MIN_LENGTH, ROUTES, passwordChangeSchema } from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet, TextField } from '#lib/ui/field/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { isThrottled } from '../forms.js';
	import { createAuthForm } from '../form.svelte.js';
	import { passwordRuleMessage } from '../password-rules.js';
	import { REAUTH_FAILED_CODE, ReauthCancelled, withReauth } from '../reauth.svelte.js';
	import { session, type AccountMark } from '../session.svelte.js';
	import { changePassword } from '../services.js';

	/**
	 * The change password form on Password and security. The backend checks the current password
	 * and the password rules, and ends the account's other sessions; this only asks.
	 */
	let {
		deps = {}
	}: {
		/** For tests. The page uses the real services. */
		deps?: Partial<{
			changePassword: (current: string, next: string) => Promise<void>;
			/** Re-run the guard once this session has ended. */
			invalidateAll: () => Promise<void>;
		}>;
	} = $props();

	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	const form = createAuthForm('chpw', ['current_password', 'new_password', 'new_password_confirm']);
	let done = $state(false);
	/** Counted so a second change renders a new status, which is announced again. */
	let changes = $state(0);
	let statusElement = $state<HTMLElement | null>(null);

	/**
	 * A 401 that is not a request to reauthenticate: this session has ended. As on the signed-in
	 * devices page, mark this device signed out and re-run the guard, which sends the player to
	 * sign in and back. `sent` is the session's mark from when the change was sent: an answer for an
	 * account that has left since changes nothing for whoever is signed in now (frontend#609).
	 */
	function endedHere(cause: unknown, sent: AccountMark): boolean {
		const error = toAppError(cause);
		if (error.status !== 401 || error.code === REAUTH_FAILED_CODE || reauthFlowsOf(error)) {
			return false;
		}
		if (!session.isCurrent(sent)) return true;
		if (session.isSignedIn) session.expire(sent);
		void (deps.invalidateAll ?? invalidateAll)();
		return true;
	}

	function submit(event: SubmitEvent) {
		done = false;
		return form.submit(event, {
			parse: () =>
				passwordChangeSchema.safeParse({
					current_password: currentPassword,
					new_password: newPassword,
					new_password_confirm: confirmPassword
				}),
			run: async (data) => {
				const change = deps.changePassword ?? changePassword;
				const sent = session.mark();
				try {
					await withReauth(() => change(data.current_password, data.new_password));
				} catch (cause) {
					// `createAuthForm` would show any throw as an error. A cancelled prompt changed
					// nothing, and an ended session goes to sign in, so neither shows one.
					if (cause instanceof ReauthCancelled || endedHere(cause, sent)) return;
					throw cause;
				}
				currentPassword = '';
				newPassword = '';
				confirmPassword = '';
				done = true;
				changes += 1;
				await tick();
				statusElement?.focus();
			},
			onError: (error, fields) => {
				const messages: Record<string, string> = {};
				const next = passwordRuleMessage(error, 'new_password');
				if (fields.current_password) messages.current_password = fields.current_password;
				if (next) messages.new_password = next;
				if (!isThrottled(error) && Object.keys(messages).length > 0) {
					form.showFields(messages);
				} else {
					form.problem = { title: error.message };
				}
			}
		});
	}
</script>

<form method="post" onsubmit={submit} novalidate aria-busy={form.busy}>
	<!-- The section line runs the full column, as every section's does. Only the fields are limited. -->
	<FieldSet class={cn(sectionClass, 'gap-4')}>
		<FieldLegend>Change password</FieldLegend>
		<div class="grid max-w-md gap-4">
			<!-- A new set after each change, so a field switched to Show is hidden again. -->
			{#key changes}
				<TextField
					id="chpw-current_password"
					name="current_password"
					label="Current password"
					type="password"
					reveal
					autocomplete="current-password"
					bind:value={currentPassword}
					error={form.errors.current_password}
				/>
				<TextField
					id="chpw-new_password"
					name="new_password"
					label="New password"
					type="password"
					reveal
					autocomplete="new-password"
					hint="At least {PASSWORD_MIN_LENGTH} characters. Avoid one you use somewhere else."
					bind:value={newPassword}
					error={form.errors.new_password}
				/>
				<TextField
					id="chpw-new_password_confirm"
					name="new_password_confirm"
					label="Confirm new password"
					type="password"
					reveal
					autocomplete="new-password"
					bind:value={confirmPassword}
					error={form.errors.new_password_confirm}
				/>
			{/key}
		</div>
	</FieldSet>

	<div class="mt-8 grid max-w-md gap-4">
		<div>
			<Button type="submit" aria-disabled={form.busy}>
				{#if form.busy}<Spinner />{/if}
				{form.busy ? 'Saving…' : 'Change password'}
			</Button>
		</div>
		<!-- Below the button, so a message doesn't push the form down and move the button. -->
		{#if form.problem}
			<Alert variant="destructive">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>{form.problem.title}</AlertTitle>
			</Alert>
		{/if}
		{#key changes}
			{#if done}
				<div bind:this={statusElement} tabindex="-1" class="outline-none">
					<Alert variant="success">
						<CircleCheckIcon aria-hidden="true" />
						<AlertTitle>Password changed. Your other signed-in devices were signed out.</AlertTitle>
						<AlertAction>
							<Button variant="link" href={resolve(ROUTES.sessions)} class="min-h-10 px-0 text-sm">
								Signed-in devices
							</Button>
						</AlertAction>
					</Alert>
				</div>
			{/if}
		{/key}
	</div>
</form>
