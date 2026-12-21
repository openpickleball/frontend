<script lang="ts">
	import SimpleHelp from './simple-help.svelte';

	let { copyText }: { copyText: (text: string) => Promise<void> } = $props();
</script>

<!-- A 320px phone, in the app's body font, as the Simple layout gives a Simple page. -->
<div data-testid="frame" class="font-body" style="width: 320px">
	<SimpleHelp {copyText} />
</div>
