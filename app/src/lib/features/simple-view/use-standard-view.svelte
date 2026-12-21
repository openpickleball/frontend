<script lang="ts">
	import { SimpleButton } from '#lib/ui/simple/index.js';
	import { simpleView } from './simple-view.svelte.js';
</script>

<!-- The way back from Simple view (frontend#758): turns it off and opens Settings, which says so. -->
<SimpleButton onclick={() => void simpleView.turnOff()}>Use the standard view</SimpleButton>
