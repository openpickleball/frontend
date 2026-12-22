<script lang="ts">
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { session } from '../session.svelte.js';

	/**
	 * For an organizer member without two-factor: organizer actions need it (backend ADR 0043).
	 * Display only: the backend enforces it. Nothing renders for anyone else, or while the
	 * memberships or two-factor are unknown.
	 */
	let {
		class: className
	}: {
		/** Space around the callout, from where the page places it. */
		class?: string;
	} = $props();
</script>

{#if session.isOrganizer && session.mfaEnrolled === false}
	<!-- Only the title: the section or page around it has the way to set two-factor up (#284). -->
	<!-- With large text on a phone the title goes under the icon (frontend#862). -->
	<div class={['@container', className]}>
		<Alert>
			<ShieldAlertIcon aria-hidden="true" />
			<AlertTitle
				class="@max-3xs:group-has-[>svg]/alert:col-span-full @max-3xs:group-has-[>svg]/alert:col-start-1"
			>
				Organizer actions need two-factor authentication.
			</AlertTitle>
		</Alert>
	</div>
{/if}
