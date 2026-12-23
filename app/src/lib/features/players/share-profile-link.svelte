<script lang="ts">
	import { tick } from 'svelte';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import ShareIcon from '@lucide/svelte/icons/share';
	import { Button } from '#lib/ui/button/index.js';
	import { QrCode } from '#lib/ui/qr-code/index.js';
	import { canShareLink, profileLink, shareLink } from './share-profile.js';

	/** The player's link as a QR code and as text, who can open it, and one way to send it. */
	let { code }: { code: string } = $props();

	const url = $derived(profileLink(code));

	// The dialog's own bottom padding, so a message scrolled into view clears the home indicator.
	const CLEAR_OF_EDGE = 'scroll-mb-[calc(32px+env(safe-area-inset-bottom))]';

	let shareFailed = $state(false);
	let sharing = $state(false);
	let copied = $state(false);
	let problem = $state<string | null>(null);
	let status = $state<HTMLElement | null>(null);
	let alert = $state<HTMLElement | null>(null);

	// One button, never two that do the same thing: Share link, or Copy link where the device
	// can't share or its share menu failed.
	const canShare = $derived(!shareFailed && canShareLink(url));

	// The messages are under the button, in a dialog that scrolls with large text. Without this a
	// press could look like it did nothing. Focus stays on the button.
	async function showMessage() {
		await tick();
		(problem ? alert : status)?.scrollIntoView({ block: 'nearest' });
	}

	async function share() {
		if (sharing) return;
		sharing = true;
		if (!(await shareLink(url))) {
			shareFailed = true;
			problem = "We couldn't open the share menu. Copy the link instead.";
			await showMessage();
		}
		sharing = false;
	}

	async function copy() {
		copied = false;
		problem = null;
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
		} catch {
			problem = "Couldn't copy. Select the link and copy it by hand.";
		}
		await showMessage();
	}
</script>

<div class="@container grid gap-4">
	<div class="grid justify-items-center gap-2">
		<QrCode value={url} label="QR code for your profile link" class="w-64" boostEcc />
		<p class="text-center text-sm break-all text-secondary select-all" data-testid="profile-link">
			{url}
		</p>
	</div>
	<p class="text-sm text-muted">
		Anyone with an OPEN account can open your profile. Anyone else is asked to sign up first.
	</p>
	<Button onclick={canShare ? share : copy} aria-disabled={sharing}>
		{#if canShare}
			<ShareIcon aria-hidden="true" />Share link
		{:else}
			<CopyIcon aria-hidden="true" />Copy link
		{/if}
	</Button>
	{#if problem}
		<p bind:this={alert} role="alert" class={['text-sm text-danger', CLEAR_OF_EDGE]}>{problem}</p>
	{/if}
	<!-- Here from the start, so a screen reader hears what is put in it. A toast is outside the
		dialog, where it may not be read out. Out of the flow while empty, so it adds no gap. -->
	<p
		bind:this={status}
		role="status"
		class={['text-center text-sm text-secondary empty:absolute', CLEAR_OF_EDGE]}
	>
		{#if copied}Link copied.{/if}
	</p>
</div>
