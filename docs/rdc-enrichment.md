# Private English enrichment

The private catalog is versioned in the dictionary repository at `merged/rdc.jsonl`. Keep it with the offline editor, its script, and `rdc-licenses.txt`. Do not put these files in public assets. No service receives dictionary text to generate candidates.

## Editing a sense

1. Open `merged/dictionary.html` in desktop Chrome or Edge. Choose **Connect merged folder** and select that same directory.
2. Select a word, or filter by **RDC suggestions** or **RDC additions**. Each original sense has its own **Edit RDC additions** button. The panel shows the printed meaning even when source-test revisions are present.
3. Separate English terms with commas. Alternatives are direct equivalents. Common usage covers contextual expressions like “hello”. Word forms include inflections and spelling variants. Romanized spellings accept Latin-script input. Related searches provide discovery only. Empty a field to remove its terms.
4. Selecting a WordNet suggestion copies it to related searches. Check that sense first. Suggestions can be irrelevant. Mark suggestions reviewed to clear the queue item. Only saved fields enter the private index. Saving updates the separate catalog and local editor search. A stale write is rejected. Keep a private Git history of catalog changes.
5. In the API repository run `npm run import:local`, then `npm run check:private`. Restart `npm run dev:private` and run `npm run smoke:private`. The reviewer does not write directly to a running database.

The ordinary Save version button records transcription revisions separately. Pending revisions and newly drafted senses are not imported from revisions.jsonl. A new sense needs an audited source row and a catalog record. If the old HTML is regenerated, rerun `python install_rdc_editor.py` from the dictionary repository on a compatible reviewer template.

## Roman spellings

Each sense has a separate headword field and a list of native meaning fragments paired with Latin spellings. The reviewer lets you change or clear each field. Empty lists suppress regeneration. The importer validates each native fragment against its source sense. Changed source definitions go to edition review. The script in scripts/roman.mjs generates approximate search spellings using script rules and a small set of alternatives. These are not pronunciation or verified linguistic data. Never extrapolate from an unreadable headword.

Headword spellings rank before native definition references. The latter appear in “In Kamtapuri meanings” and do not become English synonyms. Both work in Auto and Kamtapuri mode. As elsewhere, the search box is limited to 64 characters. Longer readings are for display. Check private/current.json for headwordRomanEntries, definitionRomanSenses and nativeSpellingGaps. Count definitions separately from entries because one entry can have several senses.

## Edition changes

Keep a private backup of the first merged folder and commit catalog edits before replacing any source. Run `npm run catalog:local -- "path/to/new/expanded.jsonl"` with the previous catalog in place. To select another catalog set the RDC_CATALOG environment variable to its absolute path. The command stages rdc.jsonl.next beside an existing catalog. It refuses to overwrite a previous proposal. Never start a new edition from an empty catalog.

Run `npm run import:local -- "path/to/new/expanded.jsonl"` and `npm run check:private -- "path/to/new/expanded.jsonl"` against the prior catalog. Each local build retains source.jsonl, rdc.jsonl, edition.json (including the review queue), IDs and resolved legacy mappings under private/<build> alongside the database. Read the build name in private/current.json. This affects only the local build pointer. Preserve the previous build directory.

The catalog id remains stable even when entry and sense IDs change. Matching checks normalized headword, homograph number, native and English definitions and grammar. An unchanged ID must agree with that signature. A regenerated ID requires a unique match on both sides. Changed, missing and ambiguous old records remain archived with edits intact. Compare archived rows with the new senses during review. Transfer applicable terms manually using the new edition reviewer. If an addition has become a printed meaning, the printed term wins. Original terms never inherit neighbors from RDC synonyms.

Review the staged catalog before adopting it as rdc.jsonl in the matching new merged directory. Keep archived rows. Retest the adopted catalog with the new source path. When the new directory becomes the default merged folder, ensure it includes rdc-editor.js. Never confuse the generated edition snapshot or review history with a public release.

## Tests and scope

- API repository: `npm test`, `npm run typecheck`, `npm run test:edition`. The rehearsal uses private/rehearsal, replaces source IDs and locators, reverses entry and sense order and changes a definition. It checks every prior catalog record, the rebuilt D1 index and preservation of the active pointer.
- Frontend repository: `npm run test:dictionary`, `npm run test:dictionary:private`, `npm run test:dictionary:editor`. The editor test uses temporary browser storage via loopback and simulates folder selection. It never saves to the real catalog.
- English forms use local wink-lexicon tags and exceptions. WordNet candidates are restricted by grammar and require human selection. Neither system certifies translations. Sentence search recognizes a short list of affirmative English openings after whole-phrase lookup fails. It is not a sentence translator.

