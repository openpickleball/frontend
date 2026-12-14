<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
	import {
		AGREEMENTS_REQUIRED_MESSAGE,
		MFA_REQUIRED,
		toAppError,
		type AppError
	} from '#lib/api/index.js';
	import { ROUTES, emailError, normalizeEmail } from '#lib/domain/index.js';
	import {
		ReauthCancelled,
		failedOnHold,
		loadAccountState,
		session,
		type OrganizerMembership
	} from '#lib/features/auth/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Badge } from '#lib/ui/badge/index.js';
	import { Trail } from '#lib/ui/breadcrumb/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { TextField } from '#lib/ui/field/index.js';
	import { Item, ItemContent, ItemGroup, ItemTitle } from '#lib/ui/item/index.js';
	import { LoadingState } from '#lib/ui/loading-state/index.js';
	import { Section } from '#lib/ui/section/index.js';
	import { Segmented } from '#lib/ui/segmented/index.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import {
		EMAIL,
		EMAIL_REFUSED,
		ENTER_EMAIL,
		INVITED_TEXT,
		INVITED_TITLE,
		INVITE_MEANS,
		INVITE_TITLE,
		LEAVE,
		MAKE,
		MEMBERS_LOADING,
		MEMBERS_LOAD_FAILED,
		MEMBERS_TITLE,
		MEMBERS_TWO_FACTOR_TITLE,
		NO_NAME,
		NO_PLAYER,
		NO_PLAYER_WHY,
		NO_PLAYER_WHY_YOU,
		REMOVE,
		ROLE,
		ROLE_LABEL,
		SEND_INVITE,
		YOU,
		inviteNotAllowed,
		managedByAdmin,
		memberGone,
		membersNotShown,
		membersProblem,
		newMembersWait,
		roleChanged,
		organizerStage,
		rolesMean,
		tooManyInvites,
		youLeft,
		yourRoleChanged
	} from '../members-copy.js';
	import {
		PLATFORMS_TRY_AGAIN,
		PLATFORMS_TWO_FACTOR_LINK,
		PLATFORMS_TWO_FACTOR_TEXT
	} from '../platforms-copy.js';
	import {
		AccountChanged,
		inviteMember,
		listMembers,
		type MemberRole,
		type OrganizerMember
	} from '../services.js';
	import MemberDialog, {
		memberName,
		type ChangeableMember,
		type MemberChange
	} from './member-dialog.svelte';

	/**
	 * The Members page, `/organizer/members/{code}`: for an admin, who may act for the organizer, with
	 * an invite, role changes and removals. The route mounts a new one for another organizer or
	 * account. Display only: the backend decides who may see or change members.
	 */
	let { code }: { code: string } = $props();

	const FIELD_ID = 'invite-email';
	const ROLE_OPTIONS = (['match_manager', 'admin'] as const).map((value) => ({
		value,
		label: ROLE_LABEL[value]
	}));

	const looseCode = (value: string) => value.toUpperCase().replaceAll('-', '');
	const isThis = (m: OrganizerMembership) => looseCode(m.organizer) === looseCode(code);
	// A failed read of the memberships leaves none. That is not the member leaving, so the page
	// keeps the one it had.
	let lastKnown: OrganizerMembership | null = null;
	const membership = $derived.by(() => {
		const found = session.organizers?.find(isThis);
		if (found) lastKnown = found;
		return found ?? (session.organizersFailed ? lastKnown : null);
	});
	const name = $derived(membership?.name ?? code);

	/** Null until the list is read. */
	let rows = $state<OrganizerMember[] | null>(null);
	let loadFailure = $state<Pick<AppError, 'kind' | 'code'> | null>(null);
	/** The account has no two-factor, so the page asks for it in place of everything else. */
	let needsTwoFactor = $state(false);

	let address = $state('');
	let role = $state<MemberRole>('match_manager');
	let fieldError = $state('');
	let inviteProblem = $state('');
	let inviting = $state(false);

	/** What the last invite or change did. `count` makes each one a new message. */
	let done = $state<{ count: number; title: string; text: string | null } | null>(null);

	/** What the confirm is for. It stays set while the dialog closes. */
	let asked = $state<MemberChange | null>(null);
	let dialogOpen = $state(false);
	/** What opened the confirm. Not every browser focuses a pressed button, so it is kept here. */
	let opener: HTMLElement | null = null;
	/** Where focus goes when the confirm closes, if not back to its button. */
	let afterChange: (() => HTMLElement | null) | null = null;

	let content = $state<HTMLDivElement | null>(null);
	let notice = $state<HTMLDivElement | null>(null);
	let problemBox = $state<HTMLDivElement | null>(null);

	let destroyed = false;
	onDestroy(() => (destroyed = true));

	/** Counts the reads, so an older one never overwrites a newer read or change. */
	let reads = 0;
	let reading = false;

	async function load() {
		const mine = ++reads;
		const current = () => !destroyed && mine === reads;
		reading = true;
		loadFailure = null;
		try {
			const found = await listMembers(code);
			if (current()) rows = found;
		} catch (cause) {
			if (!current() || cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) askForTwoFactor();
			else loadFailure = { kind: error.kind, code: error.code };
		} finally {
			if (mine === reads) reading = false;
		}
	}

	function setRows(next: OrganizerMember[]) {
		rows = next;
		// A read that is out started before this change, so its answer may be older.
		if (reading) void load();
	}

	/** A whole list, just read, so an earlier failure to read it is over. */
	function showFresh(next: OrganizerMember[]) {
		loadFailure = null;
		setRows(next);
	}

	/** Drops the list, and the answer of any read that is out. */
	function dropRows() {
		reads++;
		reading = false;
		rows = null;
		loadFailure = null;
	}

	function askForTwoFactor() {
		dropRows();
		needsTwoFactor = true;
	}

	// A match manager gets no read, since the backend would answer 404. Nor does an account known to
	// have no two-factor: that is a 403 `mfa_required`.
	const view = $derived.by(() => {
		if (membership === null) return null;
		if (membership.role !== 'admin') return 'manager';
		return session.mfaEnrolled === false ? 'two-factor' : 'list';
	});
	$effect(() => {
		const next = view;
		untrack(() => {
			if (next === null) return;
			if (next === 'two-factor') return askForTwoFactor();
			needsTwoFactor = false;
			if (next === 'manager') return dropRows();
			void load();
		});
	});

	async function loadAgain() {
		void load();
		// The button is gone. The content stays, whatever it shows next, so focus stays with it.
		await tick();
		content?.focus();
	}

	function announce(title: string, text: string | null = null) {
		done = { count: (done?.count ?? 0) + 1, title, text };
	}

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
		done = null;
		if (email === '') return refuseField(ENTER_EMAIL);
		const malformed = emailError(email);
		if (malformed) return refuseField(malformed);
		inviting = true;
		try {
			await inviteMember(code, email, role);
			if (destroyed) return;
			address = '';
			role = 'match_manager';
			announce(INVITED_TITLE, INVITED_TEXT);
			await tick();
			notice?.focus();
		} catch (cause) {
			if (destroyed || cause instanceof AccountChanged || cause instanceof ReauthCancelled) return;
			await inviteRefused(toAppError(cause));
		} finally {
			inviting = false;
		}
	}

	async function inviteRefused(error: AppError) {
		if (error.code === MFA_REQUIRED) {
			askForTwoFactor();
			await tick();
			content?.focus();
			return;
		}
		if (error.status === 422) return refuseField(EMAIL_REFUSED);
		inviteProblem =
			error.code === 'open_invites_limit'
				? tooManyInvites(name)
				: membersProblem(error, inviteNotAllowed(name));
		await tick();
		problemBox?.focus();
	}

	function ask(member: ChangeableMember, to: MemberChange['to'], button: HTMLElement) {
		if (inviting) return;
		asked = { member, to };
		opener = button;
		afterChange = null;
		dialogOpen = true;
	}

	/** What the last invite met may not be true any more, such as the limit. */
	function changeDone(title: string) {
		fieldError = '';
		inviteProblem = '';
		announce(title);
		afterChange = () => notice;
	}

	/** Admins first, then by OPEN Code, with no player last: the backend's order. */
	const byRoleAndCode = (a: OrganizerMember, b: OrganizerMember): number => {
		if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
		if (a.player === b.player) return 0;
		if (a.player === null || b.player === null) return a.player === null ? 1 : -1;
		return a.player < b.player ? -1 : 1;
	};

	function changed(member: ChangeableMember, to: MemberRole) {
		if (rows && view === 'list') {
			const next = rows.map((row) => (row.player === member.player ? { ...row, role: to } : row));
			setRows(next.sort(byRoleAndCode));
		}
		changeDone(member.you ? yourRoleChanged(name, to) : roleChanged(memberName(member), name, to));
	}

	function gone(member: ChangeableMember) {
		setRows((rows ?? []).filter((row) => row.player !== member.player));
		changeDone(memberGone(memberName(member), name));
	}

	/**
	 * Away first, then the memberships: reading them here would show this page as not found. The page
	 * is gone by then, and with it what it knows.
	 */
	async function left() {
		const text = youLeft(name);
		const others = session.organizers?.some((m) => !isThis(m)) ?? false;
		afterChange = () => content;
		await goto(resolve(others ? ROUTES.organizer : ROUTES.home), { replaceState: true });
		toast(text);
		await loadAccountState();
	}

	function mfaRequired() {
		askForTwoFactor();
		afterChange = () => content;
	}

	function closed() {
		const back = afterChange ? afterChange() : opener?.isConnected ? opener : content;
		back?.focus();
	}
</script>

<svelte:head>
	<title>{MEMBERS_TITLE} · OPEN Pickleball</title>
</svelte:head>

<Trail items={[{ label: 'Events', href: resolve(ROUTES.organizer) }, { label: MEMBERS_TITLE }]} />

<div class="pt-4">
	<h1 class="page-title">{MEMBERS_TITLE}</h1>
	<p class="mt-1 text-base wrap-anywhere text-muted">{name}</p>
</div>

{#snippet memberRow(member: OrganizerMember)}
	<Item>
		<ItemContent class="gap-4 wrap-anywhere">
			<div class="grid gap-2">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<ItemTitle>
						{member.player === null ? NO_PLAYER : (member.display_name ?? NO_NAME)}
					</ItemTitle>
					{#if member.you}<Badge>{YOU}</Badge>{/if}
				</div>
				<div class="text-sm text-muted">
					<p>{ROLE_LABEL[member.role] ?? member.role}</p>
					{#if member.player !== null}<p>{member.player}</p>{/if}
				</div>
				{#if member.player === null}
					<p class="max-w-md text-sm">{member.you ? NO_PLAYER_WHY_YOU : NO_PLAYER_WHY}</p>
				{/if}
			</div>
			{#if member.player !== null}
				{@const target = { ...member, player: member.player }}
				{@const to = member.role === 'admin' ? 'match_manager' : 'admin'}
				<div class="flex flex-wrap gap-3">
					{@render action(MAKE[to], target, to)}
					{@render action(member.you ? LEAVE : REMOVE, target, 'removed')}
				</div>
			{/if}
		</ItemContent>
	</Item>
{/snippet}

{#snippet action(label: string, member: ChangeableMember, to: MemberChange['to'])}
	<Button
		variant={to === 'removed' ? 'destructive' : 'outline'}
		size="sm"
		aria-label={`${label}, ${memberName(member)}`}
		aria-disabled={inviting}
		onclick={(event: MouseEvent & { currentTarget: HTMLElement }) =>
			ask(member, to, event.currentTarget)}
	>
		{label}
	</Button>
{/snippet}

{#snippet inviteAlert()}
	{#if inviteProblem}
		<Alert
			variant="destructive"
			bind:ref={problemBox}
			tabindex={-1}
			class="mt-4 max-w-md wrap-anywhere outline-none"
		>
			<CircleAlertIcon aria-hidden="true" />
			<AlertTitle>{inviteProblem}</AlertTitle>
		</Alert>
	{/if}
{/snippet}

<div bind:this={content} tabindex="-1" class="flow-root outline-none">
	{#if membership === null}
		<LoadingState label={MEMBERS_LOADING} variant="page" />
	{:else if needsTwoFactor}
		<Alert class="mt-8 max-w-md">
			<ShieldAlertIcon aria-hidden="true" />
			<AlertTitle>{MEMBERS_TWO_FACTOR_TITLE}</AlertTitle>
			<AlertDescription>
				{PLATFORMS_TWO_FACTOR_TEXT}
				<Button variant="link" size="inline" href={resolve(ROUTES.twoFactor)}>
					{PLATFORMS_TWO_FACTOR_LINK}
				</Button>
			</AlertDescription>
		</Alert>
	{:else}
		{#key done?.count}
			{#if done}
				<!-- Focus scrolls here, so leave room for the sticky top bar. -->
				<div
					bind:this={notice}
					tabindex="-1"
					class="my-8 max-w-md scroll-mt-(--header-height) outline-none"
				>
					<Alert variant="success" class="wrap-anywhere">
						<CircleCheckIcon aria-hidden="true" />
						<AlertTitle>{done.title}</AlertTitle>
						{#if done.text}<AlertDescription>{done.text}</AlertDescription>{/if}
					</Alert>
				</div>
			{/if}
		{/key}

		{#if view === 'manager'}
			<p class="mt-8 max-w-md wrap-anywhere">{managedByAdmin(name)}</p>
			<!-- The refusal can have brought the new role, and the form is gone with it. -->
			{@render inviteAlert()}
		{/if}

		{#if loadFailure}
			<Alert variant="destructive" class="mt-8 max-w-md wrap-anywhere">
				<CircleAlertIcon aria-hidden="true" />
				<AlertTitle>
					{#if failedOnHold(loadFailure.kind, loadFailure.code)}
						{AGREEMENTS_REQUIRED_MESSAGE}
					{:else if loadFailure.kind === 'not_found'}
						{membersNotShown(name)}
					{:else}
						{MEMBERS_LOAD_FAILED}
					{/if}
				</AlertTitle>
			</Alert>
			<Button variant="outline" size="sm" class="mt-4" onclick={() => void loadAgain()}>
				{PLATFORMS_TRY_AGAIN}
			</Button>
		{/if}

		{#if view === 'list' && rows === null && !loadFailure}
			<LoadingState label={MEMBERS_LOADING} variant="page" />
		{:else if view === 'list' && rows !== null}
			<div class="mt-4 grid max-w-md gap-2 wrap-anywhere text-muted">
				{#each rolesMean(name, organizerStage(membership)) as paragraph (paragraph)}
					<p>{paragraph}</p>
				{/each}
				{#if membership.verified}<p>{newMembersWait(name, membership.in_trial)}</p>{/if}
			</div>
			<ItemGroup class="mt-8" aria-label={MEMBERS_TITLE}>
				<!-- Members with no player have nothing of their own to tell them apart. -->
				{#each rows as member, index (member.player ?? index)}
					<li data-testid="member">{@render memberRow(member)}</li>
				{/each}
			</ItemGroup>

			<Section title={INVITE_TITLE} class="wrap-anywhere">
				<p class="max-w-md text-muted">{INVITE_MEANS}</p>
				{@render inviteAlert()}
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
					<Segmented name="role" label={ROLE} options={ROLE_OPTIONS} bind:value={role} />
					<div>
						<Button type="submit" aria-disabled={inviting} aria-busy={inviting}>
							{#if inviting}<Spinner />{/if}
							{SEND_INVITE}
						</Button>
					</div>
				</form>
			</Section>
		{/if}
	{/if}
</div>

<MemberDialog
	bind:open={dialogOpen}
	organizer={membership?.organizer ?? code}
	{name}
	stage={membership ? organizerStage(membership) : 'unverified'}
	change={asked}
	onchanged={changed}
	ongone={gone}
	onleft={left}
	onrows={showFresh}
	onmfarequired={mfaRequired}
	onclosed={closed}
/>
