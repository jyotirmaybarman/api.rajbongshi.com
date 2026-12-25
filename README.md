# Rajbongshi dictionary Worker

The repository root replaces the Nest template. See docs/dictionary for the contract and remaining production gates. Use Node 24+ and npm ci, npm run typecheck, npm test, npm run dry-run. No production data or deployment is included.

For localhost, run npm run migrate and npm run seed. Create ignored .dev.vars with ENVIRONMENT=local, ALLOWED_ORIGINS=http://localhost:3000, READS_ENABLED=true, SUGGEST_ENABLED=true and independent random SESSION_KEY and LIMIT_KEY (32+ characters each), one setting per line. Use npm run dev and connect through localhost, not 127.0.0.1. Configure Turnstile test keys and TURNSTILE_HOSTNAMES=localhost before challenge tests.

Release blockers include approved import tooling, actual D1 IDs, separate environment bindings and secrets, CAPTCHA and edge integration tests, quota monitoring, OpenAPI and rollback drill. Never deploy demo data. Existing template secrets may remain in Git history. Rotate any real credentials before sharing.
## Consistency checks

Run `npm run import:dry-run -- "path/to/merged/expanded.jsonl"` for private extraction review. The command hashes the input, audits every record, and writes an ignored private/consistency.json. A nonzero exit signals structural blockers. Counts describe findings, not unique rejected entries. Shared forms, repeated glosses, possible duplicate definitions and missing standalone components require human judgment. Neither common spellings nor shared English glosses establish equivalence. Only explicitly approved equivalents count as reviewed. Never publish this report.

The only database load currently implemented is the local demo. npm run seed first runs the audit on the SQL in memory and refuses any finding. Index complete aliases as variant and compound parts as component. Keep token matches separate from reviewed equivalents. For real releases the dry run is only a preflight. Rights, signed-off IDs, adjudication and promotion remain separate requirements under docs/dictionary/README.md.

## Private full-dictionary preview

Use Node 24+ with the locked npm dependencies and the localhost .dev.vars settings above. The sibling extraction repository is read only. No API token or Cloudflare account is needed. Run one import at a time.

1. Run `npm run import:local` from this repository. The default input is the sibling dictionary's merged/expanded.jsonl. Pass a different path after `--` to both the importer and checker if needed.
2. Run `npm run check:private`. It checks the input and generated index digests, SQLite integrity, foreign keys and every stored entry, term and held row. It cannot certify translations.
3. Run `npm run dev:private` on a free localhost port 8787. Start the sibling Nuxt site with `npm run dev:dictionary` on localhost port 3000. Restart the private Worker after each successful import. The default Wrangler seed database remains separate.
4. Run `npm run smoke:private` and the site's `npm run test:dictionary:private` against the local extraction and local spelling preferences. Keep test output private. The sample searches assume this specific dictionary.

Each build uses a fresh SQLite-backed Miniflare D1 directory. The importer writes private/current.json only after validation. A failed build leaves the previous selection intact. Old snapshot folders remain local, including incomplete attempts. The script preserves entry UUIDs across imports in private/ids.json. Keep a private backup of that mapping, the source and private/options.json. Ignore rules prevent ordinary Git staging. They do not encrypt files. Never commit database snapshots, extraction material, private mappings or credentials.

The entry table holds display forms, pronunciation, variants, the parent key and ordered senses. Each term index row identifies language, match kind, normalized key, entry and sense ordinal. The composite primary key supports exact and prefix probes. The held table keeps unresolved records outside lookup. See references are shown as references. The audit's empty-sense count includes some entries resolved through these references.

The private importer treats short gloss lists and complete phrases as provisional equivalents. Individual tokens and compound components give indirect matches. One-step associations link alternatives within a sense and shared equivalents across headwords, with a cap for highly ambiguous groups. Related words are suggestions for review. They are not verified synonyms. No automatic transitive expansion occurs.

The optional private/options.json file holds an entries object keyed by extraction locator. Each entry can provide word (checked against the source), aliases, prefer (normalized equivalent keys), or senses (zero-based sense number mapped to an array of explicit equivalents). The top-level related field accepts arrays of related English terms. This workspace includes spelling and ranking preferences and a manually grouped family for sadness. These local decisions are deliberately excluded from Git.

### Production boundary

Keep the reviewed source and the production database separate. Commit migrations, import code and synthetic tests. For production, provision a separate D1 binding and generate a new release only from rights-cleared, approved entries and reviewed indexes. Verify the manifest, counts and checksums in staging, test rollback and activate only with launch approval. Never upload the private SQLite file or re-label a private release. The Worker rejects private releases outside localhost local mode. This importer has no remote write path.
