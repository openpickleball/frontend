<script lang="ts">
	import { UseStandardView } from '#lib/features/simple-view/index.js';
	import { SimplePage } from '#lib/ui/simple/index.js';
</script>

<svelte:head>
	<title>Simple view is on · OPEN Pickleball</title>
</svelte:head>

<!-- Where turning Simple view on lands (frontend#758). Its h1 takes focus. -->
<SimplePage title="Simple view is on">
	<p class="max-w-md">Text and buttons are bigger, and there are fewer choices on each screen.</p>
	<p class="max-w-md">To go back, choose Use the standard view. Nothing you saved changes.</p>
	<UseStandardView />
</SimplePage>
