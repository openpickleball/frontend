<script lang="ts">
	import { tick } from 'svelte';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ReauthCancelled, session } from '#lib/features/auth/index.js';
	import { AccountChanged, ListPage, formatDay } from '#lib/features/organizer/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import {
		Item,
		ItemActions,
		ItemContent,
		ItemDescription,
		ItemGroup,
		ItemTitle
	} from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		ALLOW_ORGANIZER,
		ALLOW_TITLE,
		ENTER_ORGANIZER_CODE,
		ORGANIZERS_LOADING,
		ORGANIZERS_LOAD_FAILED,
		ORGANIZERS_TITLE,
		ORGANIZER_CODE_HINT,
		ORGANIZER_CODE_LABEL,
		ORGANIZER_LISTED,
		ORGANIZER_UNKNOWN,
		STOP,
		allowNotAllowed,
		allowedSince,
		clubProblem,
		organizerAllowed,
		organizerStopped,
		organizersEmpty,
		organizersIntro,
		organizersNotShown,
		stopNotAllowed,
		stopText
	} from '../copy.js';
	import {
		allowOrganizer,
		listClubOrganizers,
		stopOrganizer,
		type ClubOrganizer
	} from '../services.js';
	import ClubListPage from './club-list-page.svelte';
	import RemovalDialog from './removal-dialog.svelte';

	/**
	 * The Organizers page of a club, `/clubs/{code}/organizers`: which organizers may use the club's
	 * name, by OPEN Code, a way to allow one and to stop one. The backend gives no organizer's name,
	 * which may be a person's. The route mounts a new one for another club or account. Display only:
	 * the backend decides.
	 */
	let { code }: { code: string } = $props();

	const FIELD_ID = 'club-organizer-code';

	const club = $derived(session.clubFor(code));
	const name = $derived(club?.name ?? code);
	// An account known to have no two-factor gets no read: that is a 403 `mfa_required`.
	const view = $derived(
		club === null ? null : session.mfaEnrolled === false ? 'two-factor' : 'list'
	);
	const page = new ListPage<ClubOrganizer>({
		read: () => listClubOrganizers(code),
		view: () => view
	});

	let organizer = $state('');
	let fieldError = $state('');
	let problem = $state('');
	let allowing = $state(false);
	let problemBox = $state<HTMLDivElement | null>(null);

	/** The row the confirm is for. It stays set while the dialog closes. */
	let asked = $state<ClubOrganizer | null>(null);
	let dialogOpen = $state(false);

	async function refuseField(message: string) {
		fieldError = message;
		await tick();
		document.getElementById(FIELD_ID)?.focus();
	}

	async function allow(event: SubmitEvent) {
		event.preventDefault();
		if (allowing) return;
		const wanted = organizer.trim();
		fieldError = '';
		problem = '';
		page.done = null;
		if (wanted === '') return refuseField(ENTER_ORGANIZER_CODE);
		allowing = true;
		try {
			const row = await allowOrganizer(code, wanted);
			if (page.destroyed) return;
			organizer = '';
			page.setRows(withRow(row));
			await page.say(organizerAllowed(row.organizer, name));
		} catch (cause) {
			if (page.destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled)
				return;
			await refused(toAppError(cause));
		} finally {
			allowing = false;
		}
	}

	/** In the backend's order. A read that answered first can have brought the row already. */
	const withRow = (row: ClubOrganizer): ClubOrganizer[] =>
		[...(page.rows ?? []).filter((other) => other.organizer !== row.organizer), row].sort((a, b) =>
			a.organizer < b.organizer ? -1 : 1
		);

	async function refused(error: AppError) {
		if (error.code === MFA_REQUIRED) return page.refuseForTwoFactor();
		if (error.code === 'already_granted') {
			void page.load();
			return refuseField(ORGANIZER_LISTED);
		}
		// The backend answers an unknown code as it does an account that is no admin any more. The
		// clubs were read again before this, so they tell which, unless that read failed.
		const stillAdmin = session.isAdminOfClub(code) && !session.clubsFailed;
		const unknown = error.kind === 'not_found' && stillAdmin;
		if (unknown || error.status === 422) return refuseField(ORGANIZER_UNKNOWN);
		problem = clubProblem(error, allowNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	function ask(row: ClubOrganizer, button: HTMLElement) {
		if (allowing) return;
		asked = row;
		page.opened(button);
		dialogOpen = true;
	}

	async function isGone(): Promise<boolean> {
		const rows = await listClubOrganizers(code);
		if (!page.destroyed) page.showFresh(rows);
		return !rows.some((row) => row.organizer === asked?.organizer);
	}

	function stopped() {
		const gone = asked?.organizer ?? '';
		page.setRows((page.rows ?? []).filter((row) => row.organizer !== gone));
		// What the last try met may not be true any more, such as "on the list already".
		fieldError = '';
		problem = '';
		page.announce(organizerStopped(gone, name));
		page.focusNoticeAfter();
	}
</script>

<ClubListPage
	{page}
	{club}
	{code}
	title={ORGANIZERS_TITLE}
	loading={ORGANIZERS_LOADING}
	failed={ORGANIZERS_LOAD_FAILED}
	notShown={organizersNotShown(name)}
>
	{#snippet children(rows)}
		<div class="mt-4 grid max-w-md gap-2 wrap-anywhere text-muted">
			{#each organizersIntro(name) as line (line)}
				<p>{line}</p>
			{/each}
		</div>
		{#if rows.length === 0}
			<p class="mt-8 max-w-md wrap-anywhere">{organizersEmpty(name)}</p>
		{:else}
			<ItemGroup class="mt-8" aria-label={ORGANIZERS_TITLE}>
				{#each rows as row (row.organizer)}
					<li data-testid="club-organizer">
						<Item>
							<ItemContent>
								<ItemTitle class="open-code">{row.organizer}</ItemTitle>
								<ItemDescription>{allowedSince(formatDay(row.created_at))}</ItemDescription>
							</ItemContent>
							<ItemActions>
								<Button
									variant="destructive"
									size="sm"
									aria-disabled={allowing}
									onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
										ask(row, event.currentTarget)}
								>
									<span>{STOP}<span class="sr-only">{` ${row.organizer}`}</span></span>
								</Button>
							</ItemActions>
						</Item>
					</li>
				{/each}
			</ItemGroup>
		{/if}

		<Section title={ALLOW_TITLE}>
			{#if problem}
				<Alert
					variant="destructive"
					bind:ref={problemBox}
					tabindex={-1}
					class="mb-4 max-w-md wrap-anywhere outline-none"
				>
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{problem}</AlertTitle>
				</Alert>
			{/if}
			<form method="post" onsubmit={allow} novalidate class="grid max-w-md gap-4">
				<TextField
					id={FIELD_ID}
					name="organizer"
					label={ORGANIZER_CODE_LABEL}
					autocomplete="off"
					autocapitalize="characters"
					spellcheck={false}
					required
					readonly={allowing}
					bind:value={organizer}
					error={fieldError}
					hint={ORGANIZER_CODE_HINT}
				/>
				<div>
					<Button type="submit" aria-disabled={allowing} aria-busy={allowing}>
						{#if allowing}<Spinner />{/if}
						{ALLOW_ORGANIZER}
					</Button>
				</div>
			</form>
		</Section>
	{/snippet}
</ClubListPage>

<RemovalDialog
	bind:open={dialogOpen}
	text={asked && stopText(asked.organizer, name)}
	action={STOP}
	notAllowed={stopNotAllowed(asked?.organizer ?? '', name)}
	remove={async () => {
		if (asked) await stopOrganizer(code, asked.organizer);
	}}
	{isGone}
	explain={(error) => clubProblem(error, stopNotAllowed(asked?.organizer ?? '', name))}
	ongone={stopped}
	onmfarequired={() => page.mfaRequired()}
	onclosed={() => page.closed()}
/>
