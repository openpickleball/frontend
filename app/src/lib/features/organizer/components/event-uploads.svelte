<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import type { OrganizerEvent, UploadSummary } from '#lib/domain/index.js';
	import { LoadError } from '#lib/features/matches/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import {
		Empty,
		EmptyContent,
		EmptyDescription,
		EmptyHeader,
		EmptyTitle
	} from '#lib/ui/empty/index.js';
	import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { BACK_TO_NEWEST } from '../copy.js';
	import { PagedList } from '../paged-list.svelte.js';
	import { EVENT_UPLOADS_PAGE_SIZE, listEventUploads } from '../services.js';
	import {
		LOADING_UPLOADS,
		NO_UPLOADS_TEXT,
		NO_UPLOADS_TITLE,
		UPLOADS_LIST,
		UPLOADS_PAST_THE_END,
		UPLOADS_TITLE,
		UPLOAD_CHECKING,
		UPLOAD_FAILED,
		UPLOAD_PAGES_LABEL,
		uploadCounts
	} from '../upload-copy.js';
	import { formatWhen } from '../verification-format.js';
	import PageNav from './page-nav.svelte';

	/**
	 * The Event page's Uploads section: every results file uploaded for the Event, by any member,
	 * newest first, 20 at a time. A row opens the upload.
	 */
	let { event }: { event: OrganizerEvent } = $props();

	const list = new PagedList<UploadSummary>(
		(offset) => listEventUploads(event.code, offset),
		EVENT_UPLOADS_PAGE_SIZE
	);

	onMount(() => {
		void list.load(0);
		return () => list.stop();
	});
</script>

<Section title={UPLOADS_TITLE} tabindex={-1} class="outline-none">
	{#if list.status === 'error'}
		<LoadError kind={list.errorKind} onretry={list.retry} list={UPLOADS_LIST} />
	{:else if list.status === 'loading'}
		<LoadingState label={LOADING_UPLOADS} variant="list" />
	{:else if list.count === 0}
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{NO_UPLOADS_TITLE}</EmptyTitle>
				<EmptyDescription>{NO_UPLOADS_TEXT}</EmptyDescription>
			</EmptyHeader>
		</Empty>
	{:else if list.items.length === 0}
		<Empty>
			<EmptyHeader>
				<EmptyTitle>{UPLOADS_PAST_THE_END}</EmptyTitle>
			</EmptyHeader>
			<EmptyContent>
				<Button variant="outline" class="max-w-full whitespace-normal" onclick={() => list.turn(0)}>
					{BACK_TO_NEWEST}
				</Button>
			</EmptyContent>
		</Empty>
	{:else}
		<ItemGroup>
			{#each list.items as upload (upload.code)}
				<li>
					<Item>
						{#snippet child({ props })}
							<a
								{...props}
								href={resolve('/organizer/events/[code]/uploads/[file]', {
									code: event.code,
									file: upload.code
								})}
							>
								<ItemContent>
									<ItemTitle>{formatWhen(upload.createdAt)}</ItemTitle>
									{#if upload.status !== 'done'}
										<Badge variant={upload.status === 'pending' ? 'pending' : 'disputed'}>
											{upload.status === 'pending' ? UPLOAD_CHECKING : UPLOAD_FAILED}
										</Badge>
									{/if}
									<ItemDescription>{uploadCounts(upload)}</ItemDescription>
								</ItemContent>
								<ChevronRightIcon class="size-5 flex-none text-muted" aria-hidden="true" />
							</a>
						{/snippet}
					</Item>
				</li>
			{/each}
		</ItemGroup>
		<PageNav {list} label={UPLOAD_PAGES_LABEL} />
	{/if}
</Section>
