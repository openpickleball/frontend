<script lang="ts">
	// A chart's main point in one plain sentence, above the chart (frontend#787). The caller writes
	// it from the values as sent: this part works nothing out.
	let { text }: { text: string } = $props();
</script>

<p class="max-w-md" data-testid="chart-summary">{text}</p>
