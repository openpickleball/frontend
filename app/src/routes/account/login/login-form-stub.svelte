<script lang="ts">
	// A stand-in for the sign-in form in the page test: one button that says the player signed in.
	let { onsuccess }: { onsuccess: () => void } = $props();
</script>

<button type="button" onclick={onsuccess}>Made-up sign in</button>
