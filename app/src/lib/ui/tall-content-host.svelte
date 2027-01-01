<script lang="ts">
	import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '#lib/ui/alert-dialog/index.js';
	import { Dialog, DialogContent, DialogTitle } from '#lib/ui/dialog/index.js';
	import * as Sheet from '#lib/ui/sheet/index.js';

	/** Test host: one open dialog, alert dialog or bottom sheet with more text than fits. */
	let { part, class: className }: { part: 'dialog' | 'alert-dialog' | 'sheet'; class?: string } =
		$props();
</script>

{#snippet tall()}
	{#each { length: 100 }, line (line)}
		<p>Made-up line {line + 1}</p>
	{/each}
{/snippet}

{#if part === 'dialog'}
	<Dialog open>
		<DialogContent class={className}>
			<DialogTitle>Made-up title</DialogTitle>
			{@render tall()}
		</DialogContent>
	</Dialog>
{:else if part === 'alert-dialog'}
	<AlertDialog open>
		<AlertDialogContent class={className}>
			<AlertDialogTitle>Made-up title</AlertDialogTitle>
			{@render tall()}
		</AlertDialogContent>
	</AlertDialog>
{:else}
	<Sheet.Root open>
		<Sheet.Content side="bottom" class={className}>
			<Sheet.Title>Made-up title</Sheet.Title>
			{@render tall()}
		</Sheet.Content>
	</Sheet.Root>
{/if}
