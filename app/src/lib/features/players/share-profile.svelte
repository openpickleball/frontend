<script lang="ts">
	import LateDialogButton from './late-dialog-button.svelte';

	/** "Share profile" on your own Home (frontend#898). Its dialog has the QR code. */
	let {
		code,
		load = () => import('./share-profile-dialog.svelte')
	}: {
		code: string;
		/** Tests pass their own. */
		load?: () => Promise<typeof import('./share-profile-dialog.svelte')>;
	} = $props();
</script>

<LateDialogButton
	label="Share profile"
	failed="Share profile didn't load."
	id="share-profile-not-loaded"
	props={{ code }}
	{load}
/>
