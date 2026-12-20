<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { ROUTES } from '#lib/domain/index.js';
	import { session } from '#lib/features/auth/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { ClubForm } from '../club-form.svelte.js';
	import { CLUB_CREATED, CREATE_CLUB_NOTES, CREATE_CLUB_SUBMIT, createProblem } from '../copy.js';
	import { UnclearCreate, createClub, type ClubProfile } from '../services.js';
	import ClubFields from './club-fields.svelte';

	/** The `/clubs/new` page body. The backend decides who may create a club. */
	const form = new ClubForm();
	const ID = 'club';
	let problemBox = $state<HTMLDivElement | null>(null);
	/**
	 * The clubs from before the first try that may have worked: null when they were unknown, undefined
	 * until there is such a try. A later try compares with these, not with a list that has its club.
	 */
	let before: ClubProfile[] | null | undefined;
	let destroyed = false;
	onDestroy(() => (destroyed = true));

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const outcome = await form.submit(async (values) => {
			const known = before === undefined ? session.clubs : before;
			const made = await createClub(values, { known }).catch((error: unknown) => {
				if (error instanceof UnclearCreate) before = known;
				throw error;
			});
			// Part of the submit, so the form stays held until the new page is there: one more press
			// would create one more club, and a club can't be deleted.
			if (!destroyed) await created(made);
		}, createProblem);
		if (destroyed) return;
		if (outcome !== 'invalid' && outcome !== 'refused') return;
		// Focus what needs fixing: the first field with a message, or the form's message.
		await tick();
		const target = form.firstError;
		(target ? document.getElementById(`${ID}-${target}`) : problemBox)?.focus();
	}

	async function created({ club, name }: ClubProfile) {
		toast(CLUB_CREATED, { description: name });
		await goto(resolve(ROUTES.club, { code: club }));
	}
</script>

<div class="mt-4 grid max-w-md gap-2 text-base text-muted">
	{#each CREATE_CLUB_NOTES as note (note)}
		<p>{note}</p>
	{/each}
</div>

<form method="post" onsubmit={submit} novalidate class="mt-8 grid max-w-md gap-8">
	<div class="grid gap-4">
		<ClubFields {form} idPrefix={ID} />
	</div>

	{#if form.problem}
		<!-- The scroll margins keep it clear of the top bar and the tab bar when it takes focus. -->
		<Alert
			variant="destructive"
			bind:ref={problemBox}
			tabindex={-1}
			class="scroll-mt-(--header-height) scroll-mb-28 outline-none"
		>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{form.problem}</AlertTitle>
		</Alert>
	{/if}

	<div>
		<Button type="submit" aria-disabled={form.busy} aria-busy={form.busy}>
			{#if form.busy}<Spinner />{/if}
			{CREATE_CLUB_SUBMIT}
		</Button>
	</div>
</form>
