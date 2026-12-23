<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import WifiOffIcon from '@lucide/svelte/icons/wifi-off';
	import { resolve } from '$app/paths';
	import { AGREEMENTS_REQUIRED_MESSAGE, type AppErrorKind } from '#lib/api/index.js';
	import { ROUTES } from '#lib/domain/index.js';
	import { failedOnHold } from '#lib/features/auth/index.js';
	import { Alert, AlertAction, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';

	/**
	 * A section's failure, with Try again: offline, too many requests, or a fault on our side. The
	 * section moves focus once its retry settles. `LoadError` in `features/matches` is the matches'
	 * own, which this feature may not import. Rankings uses it too, with `signedOut` for a signed-out
	 * player and `again` and no `onretry` for its Show more failure.
	 */
	let {
		kind,
		failed,
		offline,
		onretry,
		again = 'try again',
		signedOut,
		class: className
	}: {
		kind: AppErrorKind | null;
		/** The title for any failure but offline, such as "Partners didn't load." */
		failed: string;
		/** The first sentence when offline, such as "Partners need a connection." */
		offline: string;
		/** Draws Try again. Left out, the alert has no button and `again` says what to do instead. */
		onretry?: () => void;
		/** What to do once the failure is over, such as "choose Show more again". */
		again?: string;
		/** The rest of the sentence after a Sign in link, such as "to see rankings.", for a signed-out player. */
		signedOut?: string;
		class?: string;
	} = $props();
</script>

{#if kind === 'unauthenticated' && signedOut}
	<Alert variant="destructive" class={className}>
		<CircleAlertIcon aria-hidden="true" />
		<AlertTitle>You're not signed in.</AlertTitle>
		<AlertDescription>
			<Button variant="link" size="inline" href={resolve(ROUTES.login)}>Sign in</Button>
			{signedOut}
		</AlertDescription>
	</Alert>
{:else}
	<Alert variant={kind === 'network' ? 'default' : 'destructive'} class={className}>
		{#if kind === 'network'}
			<WifiOffIcon aria-hidden="true" />
			<AlertTitle>You're offline.</AlertTitle>
			<AlertDescription>{offline} Check it, then {again}.</AlertDescription>
		{:else}
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{failed}</AlertTitle>
			<AlertDescription>
				{failedOnHold(kind)
					? AGREEMENTS_REQUIRED_MESSAGE
					: kind === 'throttled'
						? `Too many requests in a short time. Wait a minute, then ${again}.`
						: `Something went wrong on our side. Wait a moment, then ${again}.`}
			</AlertDescription>
		{/if}
		{#if onretry}
			<AlertAction>
				<!-- With large text on a narrow phone the label wraps, so the alert stays in the column. -->
				<Button variant="outline" size="sm" class="whitespace-normal" onclick={onretry}>
					Try again
				</Button>
			</AlertAction>
		{/if}
	</Alert>
{/if}
