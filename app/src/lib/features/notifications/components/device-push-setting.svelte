<script lang="ts">
	import { Alert, AlertDescription } from '#lib/ui/alert/index.js';
	import { Field, FieldDescription, FieldLabel } from '#lib/ui/field/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Switch } from '#lib/ui/switch/index.js';
	import { devicePush as appDevicePush, type DevicePush } from '../device-push.svelte.js';
	import { DEVICE_PUSH_COPY as COPY } from '../push-wording.js';

	let { push = appDevicePush }: { push?: DevicePush } = $props();

	/** The note under the description, when the browser blocks notifications. */
	const note = $derived(push.status === 'blocked' ? COPY.blocked : null);
	/** Nothing to show while it is read, without web push, or while the backend's push is off. */
	const shown = $derived(
		push.status !== 'checking' && push.status !== 'hidden' && push.status !== 'unavailable'
	);
	const errorText = $derived(
		push.error === 'turn-on'
			? COPY.turnOnFailed
			: push.error === 'turn-off'
				? COPY.turnOffFailed
				: null
	);

	// A function binding: the switch shows the status, never its own state, so a refused or failed
	// turn on leaves it off.
	function onchange(on: boolean) {
		void (on ? push.turnOn() : push.turnOff());
	}
</script>

<!--
	"Allow notifications on this device" (frontend#340). Hidden while it is read, where the
	browser has no web push, and while the backend's push is off. An iPhone or iPad in the browser gets the Home Screen steps instead
	of the switch. The permission prompt opens only from the switch.
-->
{#if shown}
	<Section title={COPY.section}>
		<div class="grid gap-4">
			{#if errorText}
				<Alert variant="destructive" class="max-w-md">
					<AlertDescription>{errorText}</AlertDescription>
				</Alert>
			{/if}
			{#if push.status === 'ios-install'}
				<div class="grid max-w-md gap-0.5 py-3" data-testid="device-push-ios">
					<span class="font-semibold text-secondary">{COPY.label}</span>
					<span class="text-sm text-muted">{COPY.iosInstall}</span>
				</div>
			{:else}
				<!-- The switch moves under the label when the label would be under 12rem (basis-48) beside it,
				as at 200% text on a phone, so nothing runs past the row (frontend#764). -->
				<div class="flex flex-wrap items-center justify-between gap-4 py-3">
					<Field class="max-w-md grow basis-48 gap-0.5">
						<FieldLabel for="device-push" class="font-semibold">{COPY.label}</FieldLabel>
						<FieldDescription id="device-push-description">{COPY.description}</FieldDescription>
						{#if note}
							<FieldDescription id="device-push-note">{note}</FieldDescription>
						{/if}
					</Field>
					<Switch
						id="device-push"
						bind:checked={() => push.status === 'on', onchange}
						disabled={push.status === 'blocked'}
						aria-busy={push.busy}
						aria-describedby={note
							? 'device-push-description device-push-note'
							: 'device-push-description'}
					/>
				</div>
			{/if}
		</div>
	</Section>
{/if}
