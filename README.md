# Rajbongshi dictionary API

The Cloudflare Worker serves search, suggestions and entry details from D1. **There is no separate live database for RDC enhancements.** Each private build combines two inputs from the sibling dictionary project's `merged` folder.

| Input | What it contributes |
| --- | --- |
| `expanded.jsonl` | Original headwords, expanded forms, definitions, pronunciation and senses |
| `rdc.jsonl` | Saved RDC additions and generated candidates, keyed by sense |

[English generation](scripts/english.mjs) uses local English lexical data. [Romanization](scripts/roman.mjs) suggests Latin spellings. The private catalog stores the resulting data and manual edits. Pending WordNet suggestions stay out of search until an editor selects and saves them. Some older spelling preferences and related groups live in ignored `private/options.json`. Back that file up separately.

[The importer](scripts/import-local.mjs) builds a fresh SQLite-backed local D1 snapshot. The `entry` table stores each sense's original definition and separate RDC fields. The `term` index maps normalized search keys to entries, sense positions and match types. Unresolved records go to `held`. [Search](src/search.ts) ranks whole meanings ahead of indirect matches. For example, “hi” can find নমস্কার without making “hi” a synonym of “respect”.

## Local setup

Use Node 24+ and `npm ci`. Keep the website, API and `RDC - Kamtapuri - English Dictionary` repositories side by side. Create an ignored `.dev.vars` with one setting per line. Replace the two placeholders with independent random secrets of at least 32 characters each.

```dotenv
ENVIRONMENT=local
ALLOWED_ORIGINS=http://localhost:3000
READS_ENABLED=true
SUGGEST_ENABLED=true
SESSION_KEY=<random session secret>
LIMIT_KEY=<different random limit secret>
```

Use Turnstile test credentials and `TURNSTILE_HOSTNAMES=localhost` for challenge testing. No remote Cloudflare account is needed for private imports.

## Refresh the local dictionary

Run one import at a time from this repository.

```powershell
npm run import:local
npm run check:private
npm run dev:private
```

The importer audits the source, builds and validates the local database, then updates `private/current.json`. The checker independently compares the stored rows against the expected data. Restart the private Worker after imports to load the selected snapshot. In a second terminal run `npm run dev:dictionary` in the website repository. Run `npm run smoke:private` here and `npm run test:dictionary:private` in the website repository.

For synthetic demo data only, use `npm run migrate`, `npm run seed` and `npm run dev` instead. The demo database is separate from the private preview. Both Workers use the same default port.

## Changing editions

1. **Back up the current state.** Commit the private catalog and preserve the original merged folder. Back up `private/current.json`, its build directory, `private/ids.json` and any `private/options.json`. Stop editing while comparing editions.
2. **Prepare the new source separately.** Keep the existing `merged/rdc.jsonl` as the input catalog. If working from a private copy, set `$env:RDC_CATALOG` to the absolute path of that existing file. Verify it exists. With no prior file, catalog generation starts a fresh catalog.
3. **Compare and stage a proposal.** Run the commands below with the new path. Inspect `private/consistency.json` and resolve structural issues before continuing. The dry run can report missing forms or empty senses that the local preview holds back.

```powershell
$source = 'C:\path\to\edition-2\merged\expanded.jsonl'
npm run import:dry-run -- "$source"
npm run catalog:local -- "$source"
```

`catalog:local` creates `rdc.jsonl.next` beside the existing catalog. It preserves the original and refuses to overwrite a pending proposal. The [reconciliation code](scripts/enrichment.mjs) compares headword, homograph number, native and English text and grammar.

| What changed | What happens |
| --- | --- |
| Same sense and matching content | Saved additions and intentional removals carry forward. |
| New IDs or order | A unique matching signature on both sides carries the stable catalog ID forward. |
| New sense | The generator proposes forms and candidates. |
| Changed, missing or ambiguous sense | Old edits remain archived. Inspect them before transferring anything to a new sense. |
| RDC term now printed in the same matched sense | The printed meaning takes precedence in search. Roman spellings remain separate. |

4. **Validate with the prior catalog still selected.** These commands change the selected local build after a successful import. They never deploy.

```powershell
npm run import:local -- "$source"
npm run check:private -- "$source"
$build = (Get-Content private/current.json -Raw | ConvertFrom-Json).build
Get-Content "private/$build/edition.json" -Raw
```

5. **Review and adopt.** Compare the review queue with the proposed catalog. Keep the previous catalog backed up. Place the reviewed proposal in the new edition's merged directory as `rdc.jsonl`, retaining archived rows. Use the matching new reviewer to transfer applicable edits. Set `$env:RDC_CATALOG` to the adopted catalog and repeat step 4. Restart the Worker, test real examples, and update the website's manual edition label only when the new edition is served. When the new folder becomes the default, clear the override with `Remove-Item Env:RDC_CATALOG` if set.
6. **Local rollback.** Stop the Worker, restore the backed-up `private/current.json` pointing to the retained old build, then restart it. Restore matching sources, IDs, preferences and catalog before checking or reimporting that edition. Restore the website label if necessary.

## Tests and release boundary

Run `npm run typecheck` and `npm test` for code checks. After a first-edition private build, `npm run test:edition` rehearses changed IDs, reordered senses and a changed definition under `private/rehearsal`. It uses specific first-edition examples, so revisit the fixtures when replacing the corpus.

See [RDC enrichment](docs/rdc-enrichment.md), [API contract](docs/dictionary/contract.md) and [release requirements](docs/dictionary/README.md). Keep database files, reports, mappings, credentials and source material private. Ignore rules do not encrypt them. Rotate any real credentials left in template history. The Worker rejects private releases outside local mode. Production requires separate D1 bindings, approved source rights and indexes, staging validation, security checks, rollback testing and launch approval. Never upload the local preview database.

## Production planning

Run `npm run plan:production` after checking the private snapshot. It estimates the lower bound for a direct table copy using 100,000 writes per day by default. Override D1_DAILY_WRITES to model the remaining budget. It does not publish or approve data.

Store database_name and database_id in ignored private/d1-target.json or set RDC_D1_NAME and RDC_D1_ID. With a target but no release, the planner writes private/wrangler.binding-check.json with no routes. Verify it with npx wrangler deploy --dry-run --config private/wrangler.binding-check.json. This checks configuration locally only. With a target and RDC_RELEASE set, the same command generates an ignored, inactive `private/wrangler.production.json` targeting api.rajbongshi.com. Use the real production database ID and the approved public release identifier (public- followed by the 64 lowercase hex characters of the public release checksum). Never use the private build identifier or its digest as a public release. The Worker checks the database release marker against EXPECTED_RELEASE before returning dictionary data. This is a binding check, not a substitute for validating the release artifact.

Keep reads and suggestions disabled until the separate public import, Turnstile, secrets and staging checks have passed. This command does not create a database, configure secrets or change DNS.

## Incremental imports into inactive D1

Keep the source SQLite database and editorial history local. The compact snapshot stores
searchable entries and sorted JSON blocks of search keys. It retains a private release
marker. Importing it does not enable public reads or deploy a Worker.

After rebuilding the local snapshot for an edit or a new edition, review held entries
and enrichment mappings first. Run `npm run plan:production` with the ignored target
file and RDC_RELEASE unset to prepare the disabled binding above. The direct-copy
estimate does not apply to this compact format.

1. Run `npm run test:compact` to check term coverage, lookup parity, timing and incremental edits.
2. Run `npm run sync:compact -- --apply` to update a separate local Wrangler database.
3. Run `npm run sync:compact -- --remote` to preview writes and deletions against D1.
4. Review the target and counts. Run `npm run sync:compact -- --remote --apply` with no concurrent writers.
5. Run `npm run sync:compact -- --remote --verify` to confirm no differences remain.

The importer compares stored row hashes, replaces changed entries and search blocks,
and deletes obsolete keys. An unchanged snapshot needs no writes. Keep the previous
local snapshot for rollback by repeating the steps with that snapshot selected.
The remote guard checks one database and a conservative write estimate against recent
usage. If it stops for capacity, wait for usage to fall and preview again. Only empty
or private compact targets are supported. Never edit D1 rows or their hashes by hand.

## Working edition release

The owner approved publishing the current edition with open editorial flags.
This exception is tied to the approved snapshot. Four held entries and the two
quarantined locators stay out. Do not carry approval into another edition.

The ignored private/publication.json records the source hash, tested snapshot,
owner decision, timestamp, count and allowed public IDs. After local and remote
snapshot checks, node scripts/prepare-public.mjs builds private/promote.sql and
private/release.json. Review the delta before applying it to an inactive copy of
that exact snapshot. Never run the promotion SQL on a different release.
Run npm run sync:compact -- --remote --verify-public to compare every key and
digest with the release inventory. Set RDC_RELEASE to the resulting public ID
for plan:production. Keep secrets in Cloudflare. Only enable reads and suggestions
after verification. For rollback disable reads and restore the previous Worker
and matching D1 binding. Stage future editions separately from the live database.
