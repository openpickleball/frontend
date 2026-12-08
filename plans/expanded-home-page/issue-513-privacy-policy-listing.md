# Plan: Update the Privacy Policy for the organizer listing (issue #513)

Part of `plans/expanded-home-page/plan.md`, Decision 5. Status: done.

Risk tier: Medium. Copy only, in one static page, but it changes what the policy says about who sees an organizer's name, and the version bump makes every account accept the policy again.

Domain skills: impeccable, not applicable because no color, type, layout or component changes. humanizer, not applicable because the repo's writing style rules govern the copy and the wording is set below. No framework, API, data, auth, payments or email skill applies: the change is text in `site/public/privacy/index.html`.

## Maintainer decisions (2026-12-07)

1. The listing will show each listed organizer's name and OPEN Code, to anyone.
2. An admin of the organizer turns the listing on or off in the app. Nothing is listed until an admin turns it on.
3. An entry comes off openpb.org within 7 days after the listing is turned off or the organizer is deleted.
4. The backend opt-in and the listing are not built. The policy says so, and words every listing line with "will", as the site's "only say what is true today" rule requires.
5. The policy names both buttons that open Tally form `Kp50eD`, "Get involved" and "Get in touch" (maintainer comment on #513), so accounts accept one new version.
6. Only an admin aged 18 or older can turn the listing on (decided 2026-12-07, after review). Any admin can turn it off.

One addition the maintainer approved (2026-12-07): an organizer that is one person and whose only member deletes their account has its name replaced with a placeholder (backend ADR 0048), but its OPEN Code still points to that person. The policy will say its entry also comes off within 7 days then.

## Acceptance criteria

1. The policy says the listing on openpb.org will show an opted-in organizer's name and OPEN Code, and that anyone can see them there.
2. The policy says an organizer will be listed only if one of its admins turns the listing on in the app, and that an admin can turn it off there.
3. The policy says an entry will come off openpb.org within 7 days after the listing is turned off, the organizer is deleted, or its only member deletes their account.
4. The policy says the listing is not built yet, and no listing line is in the present tense as if it exists.
5. "Who can see what" no longer says only the organizer's people and staff can ever see its name: it adds the listing, in the future tense.
6. Every place that named the "Get involved" form names both "Get involved" and "Get in touch".
7. The version reads "Version 12 · Effective December 7, 2026".
8. `pnpm build` in `site/` passes, and the page reads correctly in the black and ivory themes and with reduced motion.
9. Only an admin aged 18 or older can turn the listing on: the organizer listing item and "Your choices" both say so.
10. "Deleting your account", the Organizers item, says that when you are the only person who acts for an organizer, its entry in the listing will come off within 7 days, once the listing is built. The sentence sits with the only-person case, not after the line about an organizer that other people act for.
11. The organizer listing item says that anyone who sees an organizer's OPEN Code on a match will be able to find its name, and that this will name the person when the organizer is one person.

## Files that change

- `site/public/privacy/index.html`: the copy below.
- `plans/legal-pages/plan.md`: a Version 12 entry in Decisions.
- `plans/expanded-home-page/plan.md`: Decision 5 notes the policy update is done in #513.
- This plan.

## Order of work

All edits are in `site/public/privacy/index.html` unless noted. Keep the existing indentation and line wrapping style (about 120 characters).

1. Version line: `Version 11 · Effective December 7, 2026` becomes `Version 12 · Effective December 7, 2026`.
2. "This website, openpb.org", the Tally item. Replace the bold lead and first sentence:
   - `<strong>The "Get involved" form.</strong> The home page loads a script from Tally, the service that runs our "Get involved" form.`
   - becomes `<strong>The home page form.</strong> The "Get involved" and "Get in touch" buttons on the home page open the same form, run by Tally. The home page loads a script from Tally for it.`
   - Keep the rest of the item as it is.
3. "Services we use", Tally: `runs the "Get involved" form and the app's feedback form.` becomes `runs the home page form ("Get involved" and "Get in touch") and the app's feedback form.`
4. "Cookies and browser storage", On openpb.org, Tally's script: `for the "Get involved" form.` becomes `for the form that "Get involved" and "Get in touch" open.`
5. "Forms from Tally": `Tally runs the "Get involved" form on openpb.org` becomes `Tally runs the home page form on openpb.org ("Get involved" and "Get in touch")`, and `The "Get involved" form also uses Google's reCAPTCHA` becomes `The home page form also uses Google's reCAPTCHA`.
6. "If you run events or act for a club": after `<li>Whether an organizer is verified, when, and which staff or moderator account verified it.</li>`, add:
   ```html
   <li>
     <strong>The organizer listing.</strong> OPEN will list organizers on openpb.org. The listing isn't built yet. An
     organizer will be listed only if one of its admins aged 18 or older turns the listing on in the app, and any of
     its admins will be able to turn it off there. The listing will show the organizer's name and OPEN Code to anyone
     who visits openpb.org. Anyone who sees the organizer's OPEN Code on a match will then be able to find its name.
     If the organizer is one person, that will name the person. OPEN will store whether the listing is on. An
     organizer's entry will come off openpb.org within 7 days after the listing is turned off, the organizer is
     deleted, or its only member deletes their account.
   </li>
   ```
7. "Who can see what", the organizer item. At the end of the item, after `never by email address.`, add ` Once the organizer listing is built, anyone will see the name and OPEN Code of an organizer that an admin has listed.` Keep the rest of the item. (Review: inserting it after the name's sentence made "Its OPEN Code: the same people" read as "anyone".)
8. "How long we keep it": add a last item, `An organizer's entry in the listing on openpb.org, once the listing is built, will come off within 7 days after the listing is turned off, the organizer is deleted, or its only member deletes their account.`
9. "Deleting your account", the Organizers item (the case where you are the only person who acts for an organizer): before `Its events stay as they are.`, add `If it is listed on openpb.org, once the listing is built, its entry will come off within 7 days. ` (Review: placed at the end of the item, it read as applying to an organizer that other people act for.)
10. "Your choices": before `<li>Change your details in your profile.</li>`, add `<li>If you are an admin of an organizer, you will be able to turn off its listing on openpb.org in the app, and turn it on from age 18, once the listing is built.</li>`
11. `plans/legal-pages/plan.md`: after the Version 11 entry, add a Version 12 entry: frontend#513 and this plan's path (in backticks); OPEN will list organizers on openpb.org that an admin aged 18 or older opts in, showing the name and OPEN Code to anyone, with entries removed within 7 days after opt-out, deletion, or the only member's account deletion, and the listing isn't built; both buttons that open the home page's Tally form are named; checked against backend `main` at b17c4699 (inventory rows `clubs.Organizer.name` and `clubs.Organizer.public_code`, ADR 0048); the effective date is the PR date, as for Version 11; and the backend's `PRIVACY_POLICY_VERSION` must go to 12 in the same release.
12. `plans/expanded-home-page/plan.md`, Decision 5: append `#513 updated the policy (Version 12), worded with "will" because the backend opt-in isn't built.`
13. `pnpm build` in `site/`, then check `/privacy/` in both themes and with reduced motion.

## Risks

- Saying the listing exists. Every new line uses "will" or "once the listing is built". A grep for the new sentences checks it.
- Drift between the places that state the 7-day removal (organizer item, How long, Deleting your account; Who can see what states visibility only). The organizer item and How long use the same wording. The Deleting your account item covers only the case where you are the only person who acts for the organizer.
- Drift on the age rule between the organizer item and Your choices. Both say an admin aged 18 or older turns it on.
- Missing a "Get involved" form mention. Proof below counts them.
- The backend's `PRIVACY_POLICY_VERSION` (default in `config/settings.py`, which an environment variable can override) must go to 12 for accounts to be asked to accept Version 12. Changing it is outside this repo. The PR says so.
- Not done here: the backend opt-in, its inventory row, and the listing itself (#512).

## Proof

No automated test covers site copy. Proof is greps on the built page plus `pnpm build` and a look in both themes with reduced motion.

Measured on `origin/main` (9f77d55a), `site/public/privacy/index.html`:

- `grep -c '"Get involved"'` gives 6 (lines 104, 105, 540, 582, 651, 656). After the change, every line with `"Get involved"` also names `"Get in touch"` or is the home page form's definition: `grep -n '"Get involved"' | grep -v 'Get in touch'` prints nothing.
- `grep -c 'Get in touch'` gives 0. After: at least 4.
- `grep -n -i 'listing'` gives one line (307, event listings in the verification request). After: the new lines, each with "will" or "once the listing is built" in its sentence.
- Version line: after, `grep -c 'Version 12 · Effective December 7, 2026'` gives 1, and `grep -c 'Version 11'` gives 0.

Live check: serve `site/public/`, open `/privacy/`, read the changed items in black and ivory, and with reduced motion.
