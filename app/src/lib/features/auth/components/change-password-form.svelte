<script lang="ts">
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { tick } from 'svelte';
	import {
		PASSWORD_MIN_LENGTH,
		ROUTES,
		passwordChangeSchema,
		passwordSetSchema
	} from '#lib/domain/index.js';
	import { Alert, AlertAction, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldLegend, FieldSet, TextField } from '#lib/ui/field/index.js';
	import { sectionClass } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { cn } from '#lib/ui/utils.js';
	import { asAppError, isThrottled, serverMessages } from '../forms.js';
	import { createAuthForm } from '../form.svelte.js';
	import { passwordRuleMessage } from '../password-rules.js';
	import { ReauthCancelled, withReauth } from '../reauth.svelte.js';
	import { watchSameAccount } from '../same-account.js';
	import { endedHere } from '../session-ended.js';
	import { readSession } from '../session-read.js';
	import { session } from '../session.svelte.js';
	import { changePassword } from '../services.js';

	/**
	 * The change password form on Password and security. The backend checks the current password
	 * and the password rules, and ends the account's other sessions; this only asks.
	 *
	 * An account with no password but with two-factor sets its first one here, after a code or a
	 * passkey (`withReauth`), and is not asked for a current one. So it asks the backend who is signed
	 * in right before each try: another tab shares the cookie.
	 */
	let {
		deps = {}
	}: {
		/** For tests. The page uses the real services. */
		deps?: Partial<{
			changePassword(current: string | null, next: string): Promise<void>;
			/** Re-run the guard once this session has ended. */
			invalidateAll: () => Promise<void>;
		}>;
	} = $props();

	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	const form = createAuthForm('chpw', ['current_password', 'new_password', 'new_password_confirm']);
	/** The account has no password yet. */
	const first = $derived(session.passwordless);
	const { current, stillSameAccount } = watchSameAccount();
	let done = $state(false);
	/** What the last change says it did. */
	let doneTitle = $state('');
	/** Counted so a second change renders a new status, which is announced again. */
	let changes = $state(0);
	let statusElement = $state<HTMLElement | null>(null);

	/** The first password was refused, or not sent, because the account has one already. */
	class HasPassword extends Error {}

	/** Another tab may have set it. Ask for it then, and keep the new password the player typed. */
	async function askForCurrent() {
		try {
			if (session.passwordless) await readSession();
		} catch {
			// The message below says what to do.
		}
		if (!current()) return;
		if (session.passwordless) {
			form.problem = {
				title: "We couldn't set your password. Reload the page and try again."
			};
			return;
		}
		await tick();
		form.showFields({
			current_password: 'Your account has a password now. Enter it to change it.'
		});
	}

	function submit(event: SubmitEvent) {
		done = false;
		return form.submit<{ current_password: string | null; new_password: string }>(event, {
			parse: () =>
				(first ? passwordSetSchema : passwordChangeSchema).safeParse({
					current_password: currentPassword,
					new_password: newPassword,
					new_password_confirm: confirmPassword
				}),
			run: async (data) => {
				const change = deps.changePassword ?? changePassword;
				const sent = session.mark();
				const setsFirst = first;
				const verb = setsFirst ? 'set' : 'changed';
				try {
					await withReauth(async () => {
						if (setsFirst) {
							if (!(await stillSameAccount())) throw new ReauthCancelled();
							if (!session.passwordless) throw new HasPassword();
						}
						await change(data.current_password, data.new_password);
					});
				} catch (cause) {
					// `createAuthForm` would show any throw as an error. A cancelled prompt changed
					// nothing, and an ended session goes to sign in, so neither shows one.
					if (cause instanceof ReauthCancelled || endedHere(cause, sent, deps.invalidateAll))
						return;
					if (
						setsFirst &&
						(cause instanceof HasPassword || serverMessages(asAppError(cause)).current_password)
					) {
						return askForCurrent();
					}
					throw cause;
				}
				currentPassword = '';
				newPassword = '';
				confirmPassword = '';
				done = true;
				doneTitle = `Password ${verb}. Your other signed-in devices were signed out.`;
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
		<FieldLegend>{first ? 'Set a password' : 'Change password'}</FieldLegend>
		{#if first}
			<p class="max-w-md text-muted">
				Your account has no password yet. Set one to sign in without another account. We'll ask you
				to confirm it's you.
			</p>
		{/if}
		<div class="grid max-w-md gap-4">
			<!-- A new set after each change, so a field switched to Show is hidden again. -->
			{#key changes}
				{#if !first}<TextField
						id="chpw-current_password"
						name="current_password"
						label="Current password"
						type="password"
						reveal
						autocomplete="current-password"
						bind:value={currentPassword}
						error={form.errors.current_password}
					/>{/if}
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
			<Button type="submit" class="max-w-full whitespace-normal" aria-disabled={form.busy}>
				{#if form.busy}<Spinner />{/if}
				{form.busy ? 'Saving…' : first ? 'Set password' : 'Change password'}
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
						<AlertTitle>{doneTitle}</AlertTitle>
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
