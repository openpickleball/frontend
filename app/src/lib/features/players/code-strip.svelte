<script lang="ts">
	import { toast } from 'svelte-sonner';
	import type { PlayerCode } from '#lib/domain/index.js';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { Button } from '#lib/ui/button/index.js';

	let { code, class: className = 'mt-4' }: { code: PlayerCode; class?: string } = $props();

	// The player's code on Home, close under the header: the "OPEN code" caption, the code and a
	// Copy icon button, on one row. No line above it. Only the caption and code wrap, never the
	// button. A toast confirms the copy.
	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			toast('Code copied');
		} catch {
			toast("Couldn't copy. Select the code and copy it by hand.");
		}
	}
</script>

<div class={['flex items-center gap-2', className]}>
	<p class="flex min-w-0 flex-wrap items-baseline gap-x-2">
		<span class="label">OPEN code</span>
		<span class="open-code text-xl text-secondary" data-testid="my-code">
			{code}
		</span>
	</p>
	<!-- 44px target (size-11), like the theme toggle. -->
	<Button
		variant="ghost"
		size="icon"
		aria-label="Copy code"
		title="Copy code"
		class="size-11 shrink-0 text-muted hover:text-secondary"
		onclick={copy}
	>
		<CopyIcon aria-hidden="true" class="size-5" />
	</Button>
</div>
