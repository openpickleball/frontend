<script lang="ts">
	import { resolve } from '$app/paths';
	import { ROUTES } from '#lib/domain/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyMedia,
		EmptyTitle
	} from '#lib/ui/empty/index.js';

	let {
		class: className = 'mt-8'
	}: {
		/** The space above, which depends on what sits before it. */
		class?: string;
	} = $props();
</script>

<section class={['border-t border-line pt-8', className]} aria-labelledby="empty-title">
	<Empty>
		<EmptyHeader>
			<EmptyMedia>
				<span class="mark size-10 text-line" aria-hidden="true"></span>
			</EmptyMedia>
			<EmptyTitle id="empty-title">No matches yet</EmptyTitle>
			<EmptyDescription>
				<p>Matches you record, and matches other players record with you in them, show up here.</p>
			</EmptyDescription>
		</EmptyHeader>
		<EmptyContent>
			<Button href={resolve(ROUTES.record)}>Record a match</Button>
		</EmptyContent>
	</Empty>
</section>
