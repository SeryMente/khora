# Crónica evidence route

A conservative, deterministic, local route for the three context tracks: date/time, place, activity context. The fourth track preserves its existing behavior. No external inference, user location query, changes to archive authorization or schema migrations are introduced.

Evidence is an exact substring of the current text, except that distant, explicitly linked current calendar date and clock declarations may be represented by two exact literal fragments separated by ` · ` (the 180-character metadata limit remains unchanged). Candidate extraction uses compositional temporal expressions, spatial roles and a local geographic name index, activity syntax, assertion scope and repair/retraction rules. Ambiguous candidates abstain. Real/live demonstration framing is distinguished from invented examples; explicit present-tense assertion heads delimit unpunctuated speech, and matching repeated dates/weekday declarations are reconciled. Provisional ASR cannot create a confirmed track or persisted eventTime and may revoke one. The live UI exposes distinct provisional checkmarks for coherent visible interim text, immediately recomputed on revision. This is not an open-world semantic classifier or a population-calibrated confidence guarantee. Long input beyond 80,000 characters or the documented internal candidate/segment caps abstains.

## Reproducible geographic names

Source: [GeoNames cities15000](https://download.geonames.org/export/dump/cities15000.zip), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Pinned archive SHA-256: `48636acdf74d0cbe7de4bf762e841bed61523fa54f9818c832d7582d451582cf`.

Run `node lib/cronica/generate-toponyms.mjs <pinned-zip> <output.ts>` with Node.js and tar with ZIP support. Generated names: 33,600. Expected SHA-256: `0ea9bc7fa84b55c1c2bd7ec63bfb80f05b9b012f2e7a474fe4ddb9c686359cd0`. The generator checks the source hash before extraction. No network access occurs during generation or inference. A new GeoNames snapshot requires review and fresh tests. The index is only a proposal source, not proof of user location.

## Regression checks

The unit suite includes a synthetic compositional matrix and exact-source-span checks. E2E covers manual text, provisional/final ASR with a synthetic recognizer, revocation and archive handoff. Synthetic cases used during development are not independent held-out observations; passing them does not establish a statistical false-positive bound. Real-speech validation, independent annotation and representative holdout validation remain separate gates.
