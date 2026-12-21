# Send feedback asks for the form while offline

Status: active

Issue: frontend#644. Branch `issue-644-offline-feedback-test`.

Risk: medium. A one-line change in one component, but the fault is a render timing race that no Vitest test reproduces, so only repeated e2e runs prove it. It changes when existing behavior happens, not what it is.

Domain skills: no Svelte skill is installed, so none applies. `frontend-design` and `impeccable` do not apply because nothing on screen changes. No player-facing text changes, so the copy rules in `app/AGENTS.md` are not touched.

## Goal

Opening Send feedback while the device is offline never adds the form's iframe, so it never asks tally.so for the form. `e2e/feedback.spec.ts` "offers the form in a new tab when the device is offline" passes every time, unchanged.

## Cause (confirmed)

`feedback-button.svelte` keeps `status` in `$state`, starting at `loading`. A plain `$effect` resets it each time the dialog opens: `failed` when `navigator.onLine` is false. A plain `$effect` runs after the DOM update. Whether bits-ui's dialog content renders before or after that effect depends on its mount timing, so sometimes the template renders the iframe with the stale `loading` status. The iframe's request goes out at once, and only then does the effect flip `status` to `failed` and swap in the fallback link.

Measured on `origin/main` (7bd6eca0), in `app/`:

- `E2E_PORT=4191 pnpm e2e e2e/feedback.spec.ts -g "offers the form in a new tab" --repeat-each 200`: 9 failed, 191 passed. Every failure is `expect(asked).toEqual([])` with `https://tally.so/embed/EqWB5B?hideTitle=1`.
- The same test with a MutationObserver that counts every iframe added to the page, 200 repeats: 4 failed, each with an iframe added. So the iframe itself renders, not only its request.
- With only `$effect(` changed to `$effect.pre(` in the component, the same command with `--repeat-each 400`: 400 passed. At the measured rate of about 4.5%, about 18 failures were expected.
- Vitest browser probes (offline via `navigator.onLine`, opened by click, by the `open` prop at mount, and 30 times each by click and by `rerender({ open: true })`, counting iframes with a MutationObserver) never saw an iframe on `main`. The race does not happen under Vitest's mount timing, so no unit test can be red for it.

## Steps

- [ ] In `app/src/lib/ui/feedback/feedback-button.svelte`, run the per-open reset as `$effect.pre` instead of `$effect`, so `status` is set before the DOM update that renders the dialog content. Update the comment above it to say why it runs before the render: an iframe rendered with a stale status asks Tally for the form even while offline. This is the repo's existing pattern for a dialog's per-open reset (`confirm-dialog.svelte`, `rename-organizer-dialog.svelte`).
- [ ] Leave the e2e test and the unit tests unchanged. The e2e test is the regression test (frozen); it is not weakened, retried or given longer waits.
- [ ] Run the full gate.

## Proof

- Criterion "never asks for the form while offline, the test passes every time": `E2E_PORT=<free port> pnpm e2e e2e/feedback.spec.ts -g "offers the form in a new tab" --repeat-each 400` passes 400 of 400 after the change (9 of 200 fail before it).
- No regression in the online path or the timeout fallback: the whole of `e2e/feedback.spec.ts` with `--repeat-each 20`, and `src/lib/ui/feedback/feedback-button.svelte.test.ts`.
- Full gate in `app/`: `pnpm format:check`, `pnpm lint`, `pnpm check`, `pnpm test:coverage`, `pnpm build`, `pnpm e2e`. `pnpm check:build` and `pnpm e2e:pwa` are not touched by this change (no mocks, CSP or service worker), and CI runs both.

## Risks

- `$effect.pre` also runs when `timeout` changes while open, as the plain effect did. No caller changes it.
- The offline listener and timer start in the pre effect, before the DOM update. Neither touches the DOM, and `frame` is read only inside the message handler, after it is bound.

## Decisions

- Fix the component, not the test: the fault is in the app (a real offline player's browser asks Tally for the form), and the test was right to fail.
- No new unit test: none can be red for this race (measured above), and a test that passes before and after proves nothing.
