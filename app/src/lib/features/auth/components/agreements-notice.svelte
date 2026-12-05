<script lang="ts">
	import { resolve } from '$app/paths';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import { tick, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { ROUTES } from '#lib/domain/index.js';
	import { Alert, AlertDescription, AlertTitle } from '#lib/ui/alert/index.js';
	import { Button } from '#lib/ui/button/index.js';
	import { FieldError, fieldA11y } from '#lib/ui/field/index.js';
	import { NEW_TAB, PRIVACY_URL, TERMS_URL } from '#lib/ui/legal.js';
	import { Spinner } from '#lib/ui/spinner/index.js';
	import { agreements, type AgreementName, type AgreementsStore } from '../agreements.svelte.js';
	import SignOutButton from './sign-out-button.svelte';

	let {
		store = agreements,
		focusOnHold = false
	}: {
		/** The hold to show. Tests pass their own. */
		store?: AgreementsStore;
		/**
		 * Move focus to the heading when a hold starts: true once the page has loaded and the player
		 * is using it, so a refusal mid-session is not missed. A hold found on load leaves focus alone.
		 */
		focusOnHold?: boolean;
	} = $props();

	const PAGES: Record<AgreementName, { page: string; href: string }> = {
		terms_of_service: { page: 'Terms of Service', href: TERMS_URL },
		privacy_policy: { page: 'Privacy Policy', href: PRIVACY_URL }
	};

	const title = $derived(
		store.status === 'held' && store.pending.length > 0
			? `We updated our ${store.pending.map((name) => PAGES[name].page).join(' and ')}`
			: 'We updated our terms'
	);

	let heading = $state<HTMLElement | null>(null);

	const DIALOG = '[role="dialog"], [role="alertdialog"]';

	// A hold that starts after the page loaded takes focus once, so the player hears about it. Never
	// while a dialog (such as the reauthentication prompt) is open: it keeps focus, and the notice
	// waits for it to close.
	let wasHeld = false;
	let stopWaiting: (() => void) | null = null;
	$effect(() => {
		const held = store.status === 'held';
		const started = held && !wasHeld;
		wasHeld = held;
		if (!held) {
			stopWaiting?.();
			return;
		}
		if (!started || !untrack(() => focusOnHold)) return;
		void tick().then(() => {
			if (document.querySelector(DIALOG)) {
				stopWaiting?.();
				stopWaiting = afterDialogs();
				return;
			}
			heading?.focus();
			keepThroughNavigation();
		});
	});
	$effect(() => () => stopWaiting?.());

	// The hold started while a dialog was open. When it closes for a navigation (the phone Menu
	// sheet), focus falls to the page body and the player would never hear about the hold. Once no
	// dialog is open and focus is on the body, take it once, without scrolling. Focus the closing
	// dialog gave back to its opener stays there, and so does focus after a pointer or a key
	// outside the dialog, because the player moved on.
	function afterDialogs(): () => void {
		let closedAt: number | null = null;
		const playerMoved = (event: Event) => {
			if (event.target instanceof Element && event.target.closest(DIALOG)) return;
			stop();
		};
		const check = () => {
			if (document.querySelector(DIALOG)) {
				closedAt = null;
				return;
			}
			closedAt ??= Date.now();
			if (Date.now() - closedAt > 2000) return stop();
			const target = heading;
			const lost = !document.activeElement || document.activeElement === document.body;
			if (!lost || !target?.isConnected) return;
			stop();
			target.focus({ preventScroll: true });
			keepThroughNavigation();
		};
		const later = () => setTimeout(check);
		const observer = new MutationObserver(later);
		observer.observe(document.body, { childList: true, subtree: true });
		document.addEventListener('pointerdown', playerMoved, true);
		document.addEventListener('keydown', playerMoved, true);
		document.addEventListener('focusout', later, true);
		function stop() {
			observer.disconnect();
			document.removeEventListener('pointerdown', playerMoved, true);
			document.removeEventListener('keydown', playerMoved, true);
			document.removeEventListener('focusout', later, true);
			if (stopWaiting === stop) stopWaiting = null;
		}
		return stop;
	}

	// A hold can start while a navigation is still running. The router then blurs the heading and
	// resets focus to the page body. If focus ends up on the body within a moment, take it back,
	// without scrolling. A pointer or a key since the heading took focus means the player moved
	// on (a tap on plain text also leaves focus on the body): focus stays put.
	function keepThroughNavigation() {
		const target = heading;
		if (!target) return;
		const until = Date.now() + 2000;
		let moved = false;
		const playerMoved = () => {
			moved = true;
		};
		const stop = () => {
			document.removeEventListener('pointerdown', playerMoved, true);
			document.removeEventListener('keydown', playerMoved, true);
		};
		document.addEventListener('pointerdown', playerMoved, true);
		document.addEventListener('keydown', playerMoved, true);
		setTimeout(stop, 2000);
		target.addEventListener(
			'focusout',
			() => {
				setTimeout(() => {
					const lost = !document.activeElement || document.activeElement === document.body;
					if (lost && !moved && Date.now() < until && target.isConnected) {
						target.focus({ preventScroll: true });
					}
				});
			},
			{ once: true }
		);
	}

	// After an accept the notice goes away and focus would fall to the page body. Move it to the
	// page's heading (or the main region) and say the accept worked, politely. Focus the player
	// moved elsewhere stays where it is.
	let seenAccepts = untrack(() => store.accepted);
	$effect(() => {
		const accepted = store.accepted;
		if (accepted === seenAccepts) return;
		seenAccepts = accepted;
		toast('Thanks. You can keep using OPEN.');
		void tick().then(() => {
			const active = document.activeElement;
			if (active && active !== document.body && active.isConnected) return;
			const main = document.getElementById('main');
			const target = main?.querySelector<HTMLElement>('h1') ?? main;
			if (!target) return;
			if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
			target.focus();
		});
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		void store.accept({ ...store.ticked });
	}
</script>

{#if store.status === 'held' || store.status === 'error'}
	<section aria-labelledby="agreements-title" class="pt-4 pb-4" data-testid="agreements-notice">
		<!-- Not a live region: it holds a form. Focus moves to the heading instead. -->
		<Alert role={null}>
			<FileTextIcon aria-hidden="true" />
			<AlertTitle>
				<!-- The scroll margin keeps the heading clear of the sticky top bar when focus scrolls to it. -->
				<h2
					id="agreements-title"
					bind:this={heading}
					tabindex="-1"
					class="scroll-mt-(--header-height) outline-none"
				>
					{title}
				</h2>
			</AlertTitle>
			<AlertDescription class="grid gap-4">
				{#if store.status === 'held'}
					<p>Read what changed, then accept to keep using OPEN.</p>
					<form method="post" onsubmit={submit} novalidate class="grid gap-4">
						{#each store.pending as name (name)}
							{@const id = `agreements-${name}`}
							{@const a11y = fieldA11y({ id, error: store.fieldErrors[name] })}
							<div class="grid gap-2">
								<label class="flex min-h-11 items-center gap-3 text-secondary">
									<input
										{id}
										type="checkbox"
										{name}
										bind:checked={store.ticked[name]}
										{...a11y.attrs}
										class="size-5 shrink-0 accent-secondary"
									/>
									<span>
										I agree to the updated
										<!-- eslint-disable svelte/no-navigation-without-resolve -- a page on openpb.org, not in the app -->
										<a
											href={PAGES[name].href}
											target="_blank"
											rel="noopener"
											class="underline underline-offset-4 hover:text-muted"
										>
											{PAGES[name].page}<span class="sr-only">{NEW_TAB}</span>
										</a>
										<!-- eslint-enable svelte/no-navigation-without-resolve -->
									</span>
								</label>
								{#if store.fieldErrors[name]}
									<FieldError id={a11y.errorId}>{store.fieldErrors[name]}</FieldError>
								{/if}
							</div>
						{/each}
						<div class="flex flex-wrap gap-3">
							<Button
								type="submit"
								size="sm"
								class="min-h-11"
								aria-disabled={store.submitting}
								aria-busy={store.submitting}
							>
								{#if store.submitting}<Spinner />{/if}
								Accept
							</Button>
							<SignOutButton class="min-h-11" />
						</div>
						{#if store.listChanged}
							<p role="status">The list changed while you were reading. Tick each box again.</p>
						{/if}
						{#if store.failure}
							<p role="alert" class="text-danger">{store.failure}</p>
						{/if}
					</form>
					<p>
						You can still get a copy of your data or delete your account in
						<a
							href={resolve(ROUTES.settings)}
							class="underline underline-offset-4 hover:text-muted"
						>
							Settings
						</a>.
					</p>
				{:else}
					<p role="alert">{store.failure}</p>
					<div class="flex flex-wrap gap-3">
						<Button size="sm" class="min-h-11" onclick={() => void store.retry()}>Try again</Button>
						<SignOutButton class="min-h-11" />
					</div>
				{/if}
			</AlertDescription>
		</Alert>
	</section>
{/if}
