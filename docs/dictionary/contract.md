# Dictionary HTTP contract v1.0

Both repositories carry this file and fixtures.json verbatim. Use only those files and the local README to start. Backend owns contract changes. Update both copies and consumer tests together before relying on new fields. Additive optional response fields are compatible. Breaking changes require a new version. All fixtures are synthetic test cases or minimal illustrative examples, never a production release.

## Transport

Production base https://api.rajbongshi.com/v1/dictionary. Use HTTPS, UTF-8 JSON and credentials include. Browsers send Origin https://rajbongshi.com. Explicitly configure www only if served. Development uses localhost on both sides, ports 3000 and 8787. No trailing slash, query parameters, account authorization or API key. Accept application/json. POST requires application/json, optionally charset=utf-8. Reject unknown fields. Limit bodies to 4096 bytes including chunked requests. OPTIONS preflight returns 204 for allowed origins, methods and Content-Type. All data responses private, no-store including failures. Never put searches or tokens in URLs.

| Method and relative path | Body | 200 result |
|---|---|---|
| POST /session | {} | {"expiresIn":1800} and HttpOnly cookie |
| POST /search | {"q":"very poor","direction":"auto"} | {"release":"v1-demo","items":[Summary]} |
| POST /suggest | Same as search | {"release":"v1-demo","items":[Suggestion]} |
| GET /entries/{id} | None | {"release":"v1-demo","entry":Entry} |
| POST /verify | {"token":"widget-response"} | {"verifiedFor":600} and refreshed cookie |

Every response except 204 includes X-Request-ID. Release is an opaque string. IDs are stable random UUIDv4 strings unrelated to page order. Session and verify are the only cookie writers. A valid session is reused. Search, suggest, detail and verify require a valid cookie. Session expiry is absolute, verification never extends it. verifiedFor is capped by remaining seconds. No endpoint returns totals, cursors, offset navigation, dumps, adjacent words or arbitrary field selection.

## Types and matching

- direction is required. auto uses Kamtapuri and English indexes, kam uses Kamtapuri headwords, variants and pronunciation, en uses English equivalents and gloss tokens. Input must be a string, normalized NFC, trimmed with internal whitespace collapsed, 1–64 Unicode code points after normalization. Reject control characters, line breaks, unpaired surrogates, wildcard operators * % _ ? and strings without a letter or digit. Keep Bengali marks, meaningful joiners and punctuation. Never interpret input as a query language.
- One grapheme allows exact search only. Suggestions require at least two graphemes using Intl.Segmenter or equivalent. Return [] on a valid miss. Search returns up to 10 unique IDs, suggestions up to 5. Exact displayed headword or expanded phrase wins, then joined spelling, exact variant or equivalent, exact pronunciation, prefix, whole English token. Break ties by shorter display form then ID. Keep homographs separate. Use the same rank for suggestion matches, excluding gloss tokens. Selecting one opens its ID.
- Suggestion has id, headword (full display string), homograph (string or null). Summary adds gloss (string or null, first relevant English gloss up to 160 graphemes), match (exact, joined, variant, equivalent, pronunciation, prefix or token). Entry adds pronunciation (string or null), variants (string array), parent (Suggestion or null), senses (ordered nonempty array) to Suggestion. Each sense always has grammar, native and english, each a string or null, at least one definition present. No HTML. Parent is null if unpublished. Suggestions never include glosses. Prefix, component and pronunciation suggestions carry optional related=true to distinguish them from direct matches. Treat all text as untrusted.
- A parent and each compound have distinct IDs. অতি has three senses. অতি গরিব and অতি চাতুরা are separate entries. অতি গরিব and অতিগরিব must retrieve the same entry. A search for গরিব should find the compound through an indexed component alias (variant with optional component=true). Component matches rank after full forms and prefixes. Present exact, joined, equivalent and full spelling variants as direct matches. Present components, tokens and prefixes separately as related matches. Pronunciation matches have their own label. Never infer equivalence from a shared word. Preserve ইমারগুলার with ইমার গুলার as alias. Retain reversed সোনার চান. Do not fabricate translations.

## Failures

Body {"error":{"code":"RATE_LIMITED","requestId":"req-demo"}}. ID matches header. No internal messages. Expose X-Request-ID and Retry-After via CORS. Treat upstream HTML, network errors or malformed JSON as unavailable unless HTTP 429. WAF responses may be invisible to browser JS.

| Status | Codes | Consumer action |
|---|---|---|
| 400, 413, 415 | INVALID_INPUT, BODY_TOO_LARGE, UNSUPPORTED_MEDIA respectively | Correct input, never retry unchanged |
| 401 | SESSION_REQUIRED | Bootstrap once and replay current action once |
| 403 | VERIFY_REQUIRED | Show Turnstile only on this explicit code |
| 403 | VERIFY_FAILED, FORBIDDEN | Offer fresh manual challenge for failed token, stop on forbidden |
| 404, 405 | NOT_FOUND, METHOD_NOT_ALLOWED | Show missing entry or configuration error |
| 429 | RATE_LIMITED | Retry-After integer seconds, default 60, pause automatic calls |
| 503 | UNAVAILABLE | Preserve input, manual retry only |

No automated challenge loops. Successful verification replays only the latest intended action once. Hard caps still apply. Never challenge an OPTIONS request. Use error codes rather than parsing prose. Tests must compare both copies byte-for-byte and validate the sample responses, limits and error flows.