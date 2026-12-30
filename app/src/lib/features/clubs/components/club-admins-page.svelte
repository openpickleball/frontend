<script lang="ts">
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
	import { ROUTES, emailError, normalizeEmail } from '#lib/domain/index.js';
	import { ReauthCancelled, loadClubs, session } from '#lib/features/auth/index.js';
	import {
		AccountChanged,
		EMAIL,
		EMAIL_REFUSED,
		ENTER_EMAIL,
		INVITED_TEXT,
		INVITED_TITLE,
		INVITE_MEANS,
		INVITE_TITLE,
		LEAVE,
		ListPage,
		NO_NAME,
		NO_PLAYER,
		REMOVE,
		SEND_INVITE,
		YOU,
		looseCode
	} from '#lib/features/organizer/index.js';
	import { Alert, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		ADMINS_INTRO,
		ADMINS_LOADING,
		adminsLoadFailed,
		ADMINS_TITLE,
		NO_PLAYER_WHY,
		NO_PLAYER_WHY_YOU,
		adminGone,
		adminsNotShown,
		clubProblem,
		inviteNotAllowed,
		lastAdmin,
		leaveNotAllowed,
		leaveText,
		removeNotAllowed,
		removeText,
		tooManyInvites,
		youLeftAdmins
	} from '../copy.js';
	import {
		inviteClubAdmin,
		listClubAdmins,
		readClubs,
		removeClubAdmin,
		type ClubAdmin
	} from '../services.js';
	import ClubListPage from './club-list-page.svelte';
	import RemovalDialog from './removal-dialog.svelte';

	/**
	 * The Admins page of a club, `/clubs/{code}/admins`: who manages it, an invite by email, and a
	 * removal, your own row as Leave. The route mounts a new one for another club or account. Display
	 * only: the backend decides who may invite or remove.
	 */
	let { code }: { code: string } = $props();

	/** An admin with a player, the only kind the backend can remove. */
	type RemovableAdmin = ClubAdmin & { player: string };

	const FIELD_ID = 'club-invite-email';

	const club = $derived(session.clubFor(code));
	const name = $derived(club?.name ?? code);
	// An account known to have no two-factor gets no read: that is a 403 `mfa_required`.
	const view = $derived(
		club === null ? null : session.mfaEnrolled === false ? 'two-factor' : 'list'
	);
	const page = new ListPage<ClubAdmin>({ read: () => listClubAdmins(code), view: () => view });

	let address = $state('');
	let fieldError = $state('');
	let inviteProblem = $state('');
	let inviting = $state(false);
	let problemBox = $state<HTMLDivElement | null>(null);

	/** Who the confirm is for. It stays set while the dialog closes. */
	let asked = $state<RemovableAdmin | null>(null);
	let dialogOpen = $state(false);

	const nameOf = (admin: RemovableAdmin) => admin.display_name ?? admin.player;
	const askedName = $derived(asked ? nameOf(asked) : '');
	const notAllowed = $derived(
		asked?.you ? leaveNotAllowed(name) : removeNotAllowed(askedName, name)
	);

	async function refuseField(message: string) {
		fieldError = message;
		await tick();
		document.getElementById(FIELD_ID)?.focus();
	}

	async function invite(event: SubmitEvent) {
		event.preventDefault();
		if (inviting) return;
		const email = normalizeEmail(address);
		fieldError = '';
		inviteProblem = '';
		page.done = null;
		if (email === '') return refuseField(ENTER_EMAIL);
		const malformed = emailError(email);
		if (malformed) return refuseField(malformed);
		inviting = true;
		try {
			await inviteClubAdmin(code, email);
			if (page.destroyed) return;
			address = '';
			await page.say(INVITED_TITLE, INVITED_TEXT);
		} catch (cause) {
			if (page.destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled)
				return;
			await inviteRefused(toAppError(cause));
		} finally {
			inviting = false;
		}
	}

	async function inviteRefused(error: AppError) {
		if (error.code === MFA_REQUIRED) return page.refuseForTwoFactor();
		if (error.status === 422) return refuseField(EMAIL_REFUSED);
		inviteProblem =
			error.code === 'open_invites_limit'
				? tooManyInvites(name)
				: clubProblem(error, inviteNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	function ask(admin: RemovableAdmin, button: HTMLElement) {
		if (inviting) return;
		asked = admin;
		page.opened(button);
		dialogOpen = true;
	}

	/** The list is for admins only, so for your own row your clubs decide. */
	async function isGone(): Promise<boolean> {
		if (asked?.you) {
			return !(await readClubs()).some((c) => looseCode(c.club) === looseCode(code));
		}
		const rows = await listClubAdmins(code);
		if (!page.destroyed) page.showFresh(rows);
		return !rows.some((row) => row.player === asked?.player);
	}

	function gone() {
		if (!asked) return;
		if (asked.you) return void left();
		const { player } = asked;
		page.setRows((page.rows ?? []).filter((row) => row.player !== player));
		// What the last invite met may not be true any more, such as the limit.
		fieldError = '';
		inviteProblem = '';
		page.announce(adminGone(askedName, name));
		page.focusNoticeAfter();
	}

	/**
	 * Away first, then the clubs: reading them here would show this page as not found. The page is gone
	 * by then, and with it what it knows.
	 */
	async function left() {
		const text = youLeftAdmins(name);
		const others = session.clubs?.some((c) => looseCode(c.club) !== looseCode(code)) ?? false;
		const to = session.isOrganizer || others ? ROUTES.organizer : ROUTES.home;
		page.focusContentAfter();
		await goto(resolve(to), { replaceState: true });
		toast(text);
		await loadClubs();
	}
</script>

{#snippet adminRow(admin: ClubAdmin)}
	<Item>
		<ItemContent class="gap-2 wrap-anywhere">
			<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
				<ItemTitle>
					{admin.player === null ? NO_PLAYER : (admin.display_name ?? NO_NAME)}
				</ItemTitle>
				{#if admin.you}<Badge>{YOU}</Badge>{/if}
			</div>
			{#if admin.player !== null}
				<p class="text-sm text-muted">{admin.player}</p>
			{:else}
				<p class="max-w-md text-sm">{admin.you ? NO_PLAYER_WHY_YOU : NO_PLAYER_WHY}</p>
			{/if}
		</ItemContent>
		{#if admin.player !== null}
			{const target = $derived({ ...admin, player: admin.player })}
			{const label = $derived(admin.you ? LEAVE : REMOVE)}
			<ItemActions>
				<Button
					variant="destructive"
					size="sm"
					aria-label={`${label}, ${nameOf(target)}`}
					aria-disabled={inviting}
					onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
						ask(target, event.currentTarget)}
				>
					{label}
				</Button>
			</ItemActions>
		{/if}
	</Item>
{/snippet}

<ClubListPage
	{page}
	{club}
	{code}
	title={ADMINS_TITLE}
	loading={ADMINS_LOADING}
	failed={adminsLoadFailed}
	notShown={adminsNotShown(name)}
>
	{#snippet children(rows)}
		<p class="mt-4 max-w-md text-muted">{ADMINS_INTRO}</p>
		<ItemGroup class="mt-8" aria-label={ADMINS_TITLE}>
			<!-- Admins with no player have nothing of their own to tell them apart. -->
			{#each rows as admin, index (admin.player ?? index)}
				<li data-testid="club-admin">{@render adminRow(admin)}</li>
			{/each}
		</ItemGroup>

		<Section title={INVITE_TITLE} class="wrap-anywhere">
			<p class="max-w-md text-muted">{INVITE_MEANS}</p>
			{#if inviteProblem}
				<Alert
					variant="destructive"
					bind:ref={problemBox}
					tabindex={-1}
					class="mt-4 max-w-md outline-none"
				>
					<CircleAlertIcon aria-hidden="true" />
					<AlertTitle>{inviteProblem}</AlertTitle>
				</Alert>
			{/if}
			<form method="post" onsubmit={invite} novalidate class="mt-4 grid max-w-md gap-4">
				<TextField
					id={FIELD_ID}
					name="email"
					type="email"
					label={EMAIL}
					autocomplete="off"
					autocapitalize="none"
					spellcheck={false}
					required
					readonly={inviting}
					bind:value={address}
					error={fieldError}
				/>
				<div>
					<Button type="submit" aria-disabled={inviting} aria-busy={inviting}>
						{#if inviting}<Spinner />{/if}
						{SEND_INVITE}
					</Button>
				</div>
			</form>
		</Section>
	{/snippet}
</ClubListPage>

<RemovalDialog
	bind:open={dialogOpen}
	text={asked && (asked.you ? leaveText(name) : removeText(askedName, name))}
	action={asked?.you ? LEAVE : REMOVE}
	{notAllowed}
	remove={async () => {
		if (asked) await removeClubAdmin(code, asked.player);
	}}
	{isGone}
	explain={(error) =>
		error.code === 'last_admin' ? lastAdmin(name) : clubProblem(error, notAllowed)}
	ongone={gone}
	onmfarequired={() => page.mfaRequired()}
	onclosed={() => page.closed()}
/>
