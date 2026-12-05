<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { AGREEMENTS_REQUIRED_MESSAGE, type AppErrorKind } from '#lib/api/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';

	/**
	 * A section's failure, with Try again: offline, too many requests, or a fault on our side. The
	 * section moves focus once its retry settles. `LoadError` in `features/matches` is the matches'
	 * own, which this feature may not import.
	 */
	let {
		kind,
		failed,
		offline,
		onretry
	}: {
		kind: AppErrorKind | null;
		/** The title for any failure but offline, such as "Partners didn't load." */
		failed: string;
		/** The first sentence when offline, such as "Partners need a connection." */
		offline: string;
		onretry: () => void;
	} = $props();
</script>

<Alert variant={kind === 'network' ? 'default' : 'destructive'}>
	{#if kind === 'network'}
		<WifiOffIcon aria-hidden="true" />
		<AlertTitle>You're offline.</AlertTitle>
		<AlertDescription>{offline} Check it, then try again.</AlertDescription>
	{:else}
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>{failed}</AlertTitle>
		<AlertDescription>
			{failedOnHold(kind)
				? AGREEMENTS_REQUIRED_MESSAGE
				: kind === 'throttled'
					? 'Too many requests in a short time. Wait a minute, then try again.'
					: 'Something went wrong on our side. Wait a moment, then try again.'}
		</AlertDescription>
	{/if}
	<AlertAction>
		<Button variant="outline" size="sm" onclick={onretry}>Try again</Button>
	</AlertAction>
</Alert>
