# Rajbongshi dictionary Worker

The repository root replaces the Nest template. See docs/dictionary for the contract and remaining production gates. Use Node 24+ and npm ci, npm run typecheck, npm test, npm run dry-run. No production data or deployment is included.

For localhost, run npm run migrate and npm run seed. Create ignored .dev.vars with ENVIRONMENT=local, ALLOWED_ORIGINS=http://localhost:3000, READS_ENABLED=true, SUGGEST_ENABLED=true and independent random SESSION_KEY and LIMIT_KEY (32+ characters each), one setting per line. Use npm run dev and connect through localhost, not 127.0.0.1. Configure Turnstile test keys and TURNSTILE_HOSTNAMES=localhost before challenge tests.

Release blockers include approved import tooling, actual D1 IDs, separate environment bindings and secrets, CAPTCHA and edge integration tests, quota monitoring, OpenAPI and rollback drill. Never deploy demo data. Existing template secrets may remain in Git history. Rotate any real credentials before sharing.
## Consistency checks

Run `npm run import:dry-run -- "path/to/merged/expanded.jsonl"` for private extraction review. The command hashes the input, audits every record, and writes an ignored private/consistency.json. A nonzero exit signals structural blockers. Counts describe findings, not unique rejected entries. Shared forms, repeated glosses, possible duplicate definitions and missing standalone components require human judgment. Neither common spellings nor shared English glosses establish equivalence. Only explicitly approved equivalents count as reviewed. Never publish this report.

The only database load currently implemented is the local demo. npm run seed first runs the audit on the SQL in memory and refuses any finding. Index complete aliases as variant and compound parts as component. Keep token matches separate from reviewed equivalents. For real releases the dry run is only a preflight. Rights, signed-off IDs, adjudication and promotion remain separate requirements under docs/dictionary/README.md.
