<script lang="ts">
	import { untrack } from 'svelte';
	import { AGREEMENTS_REQUIRED_MESSAGE, loadFailedText } from '#lib/api/index.js';
	import { failedOnHold, session } from '#lib/features/auth/index.js';
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Field, FieldDescription, FieldLabel } from '#lib/ui/field/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { EMAIL_COPY as COPY, EMAIL_ROWS } from './email-copy.js';
	import { EmailSettingsStore, type EmailSettingsDeps } from './email-settings-store.svelte.js';

	let {
		deps = {}
	}: {
		/** For tests. The page uses the real services. */
		deps?: Partial<EmailSettingsDeps>;
	} = $props();

	const settings = untrack(() => new EmailSettingsStore(deps));

	// Read once. It does not wait for `myCode`, which Settings only peeks at: after a failed peek
	// the section would never show, and the emails link here. Nothing is read during a sign out.
	$effect(() => {
		if (!session.isSignedIn || session.signOutPending) return;
		untrack(() => {
			if (settings.status === 'idle') void settings.load();
		});
	});
</script>

<!--
	The emails a player can turn off (frontend#784). Both emails link to Settings, so the switches
	are right here. It holds its own Section, so an account with no player sees none. A key on the
	account gives another account its own. Nothing is locked at any age: the backend allows it.
-->
{#if settings.status !== 'unavailable'}
	<Section title={COPY.section}>
		{#if settings.status === 'ready' && settings.emails}
			{const emails = $derived(settings.emails)}
			<div class="grid gap-4">
				{#if settings.error}
					<Alert variant="destructive" class="max-w-md">
						<AlertDescription>{settings.error}</AlertDescription>
					</Alert>
				{/if}
				<ul class="grid divide-y divide-line">
					{#each EMAIL_ROWS as row (row.key)}
						<!-- The switch moves under the label when the label would be under 12rem (basis-48) beside
							it, as at 200% text on a phone, as the other Settings rows do (frontend#764). -->
						<li class="flex flex-wrap items-center justify-between gap-4 py-3">
							<Field class="max-w-md grow basis-48 gap-0.5">
								<FieldLabel for={row.key} class="font-semibold">{row.label}</FieldLabel>
								<FieldDescription id="{row.key}-description">{row.description}</FieldDescription>
							</Field>
							<!-- A function binding: the switch shows the store's value, so a failed save puts it back. -->
							<Switch
								id={row.key}
								bind:checked={() => emails[row.key], (on) => void settings.set(row.key, on)}
								aria-describedby="{row.key}-description"
							/>
						</li>
					{/each}
				</ul>
				<p class="max-w-md text-sm text-muted">{COPY.alwaysSent}</p>
			</div>
		{:else if settings.status === 'error'}
			<p class="max-w-md text-base text-muted">
				{failedOnHold(null, settings.errorCode)
					? AGREEMENTS_REQUIRED_MESSAGE
					: loadFailedText(settings.errorKind, 'your settings')}
			</p>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => settings.load()}>
				Try again
			</Button>
		{:else}
			<!-- About the height of the switches, so the sections below don't jump far when they come
				(frontend#866). -->
			<LoadingState label={COPY.loading} variant="line" class="min-h-64 content-start" />
		{/if}
	</Section>
{/if}
