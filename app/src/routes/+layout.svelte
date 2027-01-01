<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { afterNavigate, goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy, onMount, untrack } from 'svelte';
	import {
		AgreementsNotice,
		ReauthPrompt,
		SignOutButton,
		agreements,
		holdsLinkAddress,
		isAccountPath,
		isBarePath,
		appOpened,
		loadAccountState,
		onSignOut,
		passkeysSupported,
		requestReauth,
		session,
		setPushSource,
		setSignOutWarning,
		setForgetDeletedAccount,
		setUnsentMatchesSource,
		stillSignedInAs,
		watchAccountBeforeChanges,
		watchAgreementsRequired,
		watchMfaRequired,
		watchSessionExpiry
	} from '#lib/features/auth/index.js';
	import { matchCache, needsYou, ownerKey, rememberMatch } from '#lib/features/matches/index.js';
	import { devicePush, notifications } from '#lib/features/notifications/index.js';
	import { EARLIER_READ } from '#lib/features/same-teams/index.js';
	import {
		QueueNotice,
		offlineQueue,
		signOutWarning,
		type QueuedMatch,
		type SentMatch
	} from '#lib/features/offline/index.js';
	import { clearAllDrafts, withThanks } from '#lib/features/record-match/index.js';
	import { toast } from 'svelte-sonner';
	import { ROUTES } from '#lib/domain/index.js';
	import {
		forgetKeptLists,
		forgetOwnPlayerRead,
		initials,
		isPreview,
		myCode
	} from '#lib/features/players/index.js';
	import { simpleView } from '#lib/features/simple-view/index.js';
	import { replayEarlyBack } from '#lib/early-back.js';
	import { AppShell, focusAccountTrigger } from '#lib/ui/app-shell/index.js';
	import { Toaster } from '#lib/ui/sonner/index.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The first page has read what it needs by now: a child mounts before its layout.
	onMount(appOpened);

	// A Back or Forward pressed before the router listened (frontend#960).
	afterNavigate(({ type }) => replayEarlyBack(type));

	// The account menu's name, before the player's details are read. The button names the account.
	let signOutDialog = $state<ReturnType<typeof SignOutButton>>();
	const accountName = $derived(myCode.displayName ?? 'Your account');
	const accountInfo = $derived({
		name: accountName,
		firstName: myCode.firstName,
		initials: myCode.displayName ? initials(myCode.displayName) : '',
		picture: myCode.picture?.small,
		signOut: () => signOutDialog?.start(),
		signOutHeld: session.signingOut || session.deleting
	});

	// The match cache belongs to one account and one player code. session.email is read straight
	// off the session store, because the cache needs the answer now, not a promise.
	matchCache.setOwnerSource(() => ownerKey(session.email, myCode.code));

	// A sign out or an account switch must never leave the last account's code in the store. The
	// first read of the session (from unknown) is not a change.
	let lastAccount: string | null = null;
	$effect(() => {
		if (session.status === 'unknown') return;
		const account = `${session.status}|${session.email}`;
		if (lastAccount !== null && lastAccount !== account) {
			const wasSignedIn = lastAccount.startsWith('signed_in|');
			untrack(() => {
				agreements.reset();
				myCode.reset();
				matchCache.reset();
				needsYou.reset();
				notifications.reset();
				forgetKeptLists();
				// Another account on this device must never get this one's notices.
				if (wasSignedIn) void devicePush.forget();
			});
		}
		lastAccount = account;
	});

	// The bell counts what needs the player on every page, so the code is read here (read only,
	// nothing is created) when no page has asked for it yet. The match cache is keyed by it. The
	// account pages have no bell.
	$effect(() => {
		// A sign out clears the code first, and must not read it again.
		if (session.signingOut) return;
		if (session.isSignedIn && !isAccountPath(page.url.pathname) && myCode.status === 'idle') {
			untrack(() => void myCode.peek());
		}
	});

	// The bell counts what needs the player. Read it once their code is known. The Needs you filter
	// reads it again, and a confirm or vouch updates it through the cache.
	$effect(() => {
		if (session.isSignedIn && myCode.status === 'ready' && myCode.code) {
			untrack(() => void needsYou.load());
		}
	});

	// The bell's unread dot. The Notifications page reads the list again when it opens.
	$effect(() => {
		// The address too: another tab can change the account with no sign out here in between.
		if (session.isSignedIn && session.email) untrack(() => void notifications.load());
	});

	// An installed app stays open for days, so both lists are read again when it comes back to the
	// front (frontend#1057), once the last read is more than a minute old.
	const MINUTE = 60_000;
	const oldLists = () =>
		[needsYou, notifications].filter(
			({ readAt }) => readAt !== null && Date.now() - readAt > MINUTE
		);
	const mayRead = () => session.isSignedIn && !session.signOutPending && !session.deleting;
	async function cameBack() {
		if (document.visibilityState !== 'visible' || !mayRead() || oldLists().length === 0) return;
		// Another tab may have changed the account meanwhile. Its lists must not show as this one's.
		const { email } = session;
		const before = follows;
		const same = await stillSignedInAs(email).catch(() => false);
		if (!mayRead()) return;
		if (!same) {
			// This tab has the other account now, so a change here would pass the check before it. A
			// change that went out meanwhile may have said so already.
			if (session.email && session.email !== email && follows === before) {
				followAccount(session.email, 'The account was changed in another tab.');
			}
			return;
		}
		for (const list of oldLists()) void list.readAgain();
	}

	// Web push on this device (frontend#340): where it stands, for Settings, and the subscription
	// registered again when it is on, so the backend keeps it. Asks for no permission.
	$effect(() => {
		if (session.isSignedIn) untrack(() => void devicePush.check());
	});

	// The offline queue belongs to the signed-in account, and sends when it is set (frontend#33).
	$effect(() => {
		const email = session.isSignedIn ? session.email : null;
		untrack(() => void offlineQueue.setAccount(email));
	});
	onDestroy(offlineQueue.start());
	// The effect above runs a moment after the session changes. No match goes out in between.
	onDestroy(offlineQueue.setAccountCheck((email) => session.isSignedIn && session.email === email));
	// On app open, delete matches that waited too long, for every account on this device.
	void offlineQueue.purgeExpired();

	// Signing out on purpose, or deleting the account, clears the code and name at once, before
	// the backend answers. It also deletes that account's unsent matches and kept record form from the device, after the
	// Sign out button or the delete dialog warned. A sign out waits for what it returns. A deletion passes the deleted account's email,
	// which a 401 that raced it may already have signed out of the queue.
	onDestroy(
		onSignOut((email) => {
			myCode.reset();
			needsYou.reset();
			notifications.reset();
			forgetKeptLists();
			// The backend removes this device's subscription on a sign out. The browser drops it too.
			const push = devicePush.forget();
			const matches = email ? offlineQueue.forgetEmail(email) : offlineQueue.forget();
			// The kept record form holds other players' codes and names, so it goes too.
			clearAllDrafts();
			return Promise.allSettled([push, matches]);
		})
	);
	onDestroy(setPushSource(() => devicePush.status === 'on'));
	onDestroy(setSignOutWarning(() => signOutWarning(offlineQueue.unsent)));
	onDestroy(setUnsentMatchesSource(() => offlineQueue.unsent));
	// A deletion whose answer came after another account signed in here deletes only its own queue.
	onDestroy(setForgetDeletedAccount((email) => offlineQueue.forgetEmail(email)));

	// Say when queued matches reach the backend, and hand new ones to the match cache.
	onDestroy(offlineQueue.onSent(announceSent));

	// Leaving a page whose address holds a link request (frontend#520) or an invite
	// (frontend#517, frontend#518) takes its place in the history.
	const inPlace = $derived(holdsLinkAddress(page.url));

	// No nav: the bare pages, and the welcome at a player's or a club's link (frontend#897,
	// frontend#993), whose address has the nav for a signed-in player.
	const bare = $derived(isBarePath(page.url.pathname) || page.data?.welcome === true);

	/** Open a page of the app from a toast or a button, which are outside the links that `inPlace` covers. */
	function open(href: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- every caller resolves the path
		void (inPlace ? goto(href, { replaceState: true }) : goto(href));
	}

	function announceSent(sent: SentMatch[]) {
		for (const item of sent) if (item.match) rememberMatch(item.match);
		const [only] = sent;
		if (sent.length === 1 && only.code) {
			const code = only.code;
			toast(withThanks('Your match was sent'), {
				action: {
					label: 'View',
					onClick: () => open(resolve('/matches/[code]', { code }))
				}
			});
			return;
		}
		const text = sent.length === 1 ? 'Your match was sent' : `${sent.length} matches were sent`;
		toast(withThanks(text), {
			action: { label: 'View', onClick: () => open(resolve(ROUTES.matches)) }
		});
	}

	function fix(item: QueuedMatch) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() builds the path, the query is added after
		void goto(`${resolve(ROUTES.record)}?fix=${encodeURIComponent(item.id)}`);
	}

	// When the session ends mid-use, the first 401 marks this device signed out, which clears the
	// code and the cache above. Re-running the loads lets the guard send the player to sign in,
	// with `next` set to this page. Set up at the top level, before any child page calls the API.
	onDestroy(watchSessionExpiry(() => void invalidateAll()));

	// Mounts the page again when it changes.
	let pageKey = $state(0);

	// Another account signed in in another tab, and a change here found out before it was sent, or the
	// app did as it came back to the front. The page is mounted again for that account, so nothing
	// typed for the last one can be sent as it.
	let follows = 0;
	function followAccount(email: string, description: string) {
		follows++;
		pageKey++;
		void invalidateAll();
		toast(`You're now signed in as ${email}`, { id: 'account-changed', description });
	}
	onDestroy(
		watchAccountBeforeChanges((email) =>
			followAccount(
				email,
				"The account was changed in another tab. If you just sent or changed something here, it wasn't saved."
			)
		)
	);

	// Any 403 `mfa_required` gets one explanation, not each screen's own error. An account with
	// two-factor only has to confirm with a code in this session; any other needs to set it up.
	// The two-factor page already says how to set it up, so it gets no set-up toast.
	const twoFactorPath = resolve(ROUTES.twoFactor);
	// Whether the last refusal asked for set-up, even when this page showed no toast for it. A
	// plain variable: only the page change reruns the effect below.
	let lastWasSetUp = false;
	onDestroy(
		watchMfaRequired((enrolled) => {
			lastWasSetUp = !enrolled;
			if (enrolled) {
				// `requestReauth` adds the passkey of an account known to have one, where the browser
				// can use it (frontend#440). Say only what this account and browser can use.
				toast(
					passkeysSupported() && (session.passkeys ?? 0) > 0
						? 'Confirm with your passkey or a code.'
						: session.totp === false
							? 'Confirm with a recovery code.'
							: 'Confirm with a code from your authenticator app.',
					{
						id: 'mfa-required',
						description: 'This needs a session that passed two-factor. Then try again.',
						action: { label: "Confirm it's you", onClick: () => void requestReauth(['code']) }
					}
				);
				return;
			}
			// A confirm toast from before may still be up, and this account has no code to give.
			if (page.url.pathname === twoFactorPath) {
				toast.dismiss('mfa-required');
				return;
			}
			toast('This needs two-factor authentication.', {
				id: 'mfa-required',
				description: 'Set up two-factor authentication in your profile, then try again.',
				action: { label: 'Set up two-factor', onClick: () => open(resolve(ROUTES.twoFactor)) }
			});
		})
	);
	// A 403 `agreements_required` (backend ADR 0082) shows one notice above every page. Once the
	// player accepts, run what the hold refused again: the page's loads, the code if a screen had
	// asked for it, Needs you, the notifications, and the matches waiting on this device.
	// The reads this layout runs in the background and runs again itself after the accept. Only
	// another refused read, the page's own, mounts the page again. Needs you reads
	// `me/matches?show=needs-you`, and the Matches pills read the same path with other states, so
	// its entry names the query too, as does the read of one day's matches before a match is sent.
	// The queue sends again after the accept, and a form stays as the player filled it.
	const BACKGROUND_READS = [
		'/api/v1/me/notifications',
		'/api/v1/me/matches?show=needs-you',
		EARLIER_READ,
		'/api/v1/organizer/organizers',
		'/api/v1/clubs'
	];
	function readAgain() {
		// One sent before the accept may still be refused, so nothing joins it now.
		forgetOwnPlayerRead();
		void invalidateAll();
		// The organizers and clubs the hold refused, so a new one or a verified one shows.
		void loadAccountState();
		if (myCode.status !== 'idle') void myCode.load();
		void needsYou.load();
		void notifications.load();
		void offlineQueue.flush();
	}
	// An accept during a sign out waits for it, and reads only if the player is still signed in.
	let acceptedMeanwhile = $state(false);
	$effect(() => {
		if (!acceptedMeanwhile || session.signingOut) return;
		acceptedMeanwhile = false;
		if (session.isSignedIn) untrack(readAgain);
	});
	onDestroy(
		watchAgreementsRequired(
			() => {
				if (session.signOutPending) acceptedMeanwhile = true;
				else readAgain();
			},
			{ background: BACKGROUND_READS }
		)
	);
	// When the hold refused the page's own read, the accept moves `agreements.revision` and the
	// page is mounted again, so it loads again. Not once the player typed into the page (outside
	// the notice): what they typed stays. Typing counts until the page changes.
	let typed = false;
	let seenRevision = untrack(() => agreements.revision);
	$effect(() => {
		const revision = agreements.revision;
		if (revision === seenRevision) return;
		seenRevision = revision;
		if (typed) return;
		untrack(() => pageKey++);
	});
	$effect(() => {
		void page.url.pathname;
		typed = false;
	});
	function markTyped(event: Event) {
		const target = event.target;
		if (!(target instanceof Element)) return;
		if (target.closest('[data-testid="agreements-notice"]')) return;
		if (target.closest('#main')) typed = true;
	}
	// A hold found while the app opens leaves focus alone. One that starts later, after the player
	// moved to another page or used this one, takes focus so it is not missed.
	let inUse = $state(false);
	const firstPath = page.url.pathname;
	$effect(() => {
		if (page.url.pathname !== firstPath) inUse = true;
	});
	const markInUse = () => {
		inUse = true;
	};

	// A set-up toast raised on another page would cover the setup form: close it on arrival. The
	// confirm toast stays, because its code prompt is a step the page does not offer.
	$effect(() => {
		if (page.url.pathname === twoFactorPath && lastWasSetUp) {
			toast.dismiss('mfa-required');
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<svelte:document onvisibilitychange={cameBack} />
<svelte:window
	onpointerdowncapture={markInUse}
	onkeydowncapture={markInUse}
	oninputcapture={markTyped}
	onchangecapture={markTyped}
/>

<!-- The account pages have no nav: most are for a player who isn't signed in yet, and the data
	export link, the two link pages and an invite keep the same bare page. -->
<!-- Every link inside takes this: no link request or invite stays behind in the history (`inPlace`). -->
<div class="contents" data-sveltekit-replacestate={inPlace ? 'true' : undefined}>
	<!-- The preview of your own Insights pages is marked as any player's page (frontend#467).
		Simple view (frontend#758) changes only the chrome around the page, never the page itself. -->
	<AppShell
		pathname={page.url.pathname}
		{bare}
		simple={simpleView.active && !bare}
		account={session.isSignedIn ? accountInfo : null}
		needsYou={session.isSignedIn ? needsYou.count : 0}
		unread={session.isSignedIn && notifications.unread}
		organize={session.isSignedIn && session.canOrganize}
		ownCode={session.isSignedIn && !isPreview(page.url) ? myCode.code : null}
	>
		{#if session.isSignedIn && page.url.pathname !== resolve(ROUTES.signOut)}
			<!-- Above every page, the bare account pages too: the backend holds them all (ADR 0082).
				Not on the sign-out page, which has one job. -->
			<AgreementsNotice focusOnHold={inUse} />
		{/if}
		{#if session.isSignedIn && !bare}
			<QueueNotice onfix={fix} onopen={(code) => open(resolve('/matches/[code]', { code }))} />
		{/if}
		<!-- A new key after an accept that ended a hold on the page's own read, so it loads again, and
			when another account turns out to be signed in. -->
		{#key pageKey}{@render children()}{/key}
	</AppShell>
</div>
<Toaster />
<!-- One prompt for every call that needs a recent password or code (withReauth). -->
<ReauthPrompt />

<!-- No button: the account menu and the Account tab start the sign out. -->
<SignOutButton bind:this={signOutDialog} button={false} onCloseAutoFocus={focusAccountTrigger} />
