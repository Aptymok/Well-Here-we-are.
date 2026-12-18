# WELL, HERE WE ARE.

A personal editorial journal for life, work, experiments, thoughts, encounters, and field notes.

## Local development

Requirements: Bun and a recent Node.js LTS release.

```bash
bun install
bun run dev
```

The local server listens on port 3000. Open `http://localhost:3000`.

## Environment

Copy `.env.example` to `.env` when you need the AI research features or private author console.

- `GEMINI_API_KEY`: required only for Gemini-powered writing and research actions.
- `SFI_ADMIN_PASSWORD`: private author password; minimum 12 characters.
- `SFI_ADMIN_SESSION_SECRET`: independent random signing secret; minimum 32 characters.
- `APP_URL`: optional canonical base URL used by RSS and sitemap output.

The public reader does not require author credentials. Without both author credentials, administrative API operations fail closed and the Author Console remains unavailable.

## Verification

```bash
bun run lint
bun run build
```

GitHub Actions runs both checks on pushes to `main`.

## Publication and privacy model

- Public articles are published deliberately through the private Author Console.
- Journey notes remain private unless the author writes and approves a separate public excerpt; AI analysis, sources, and location stay private.
- Investigations are private when saved to the dossier; public inquiries are temporary.
- Graph nodes marked restricted and unattached media remain private.
- Public AI inquiries are temporary and are not written to the private dossier.
- New evidence graph nodes default to restricted access.
- Previous article versions are retained before edits and unpublishing; authors can restore a retained version from the console.
- Journey entries, evidence nodes, relationships and uploaded media can be archived and restored; original media files are not deleted by the archive action.
- Uploaded media is checked against its declared file signature before acceptance.
- If the local journal archive is unreadable, the server refuses to overwrite it with empty starter data; state writes use an atomic file replacement.

## Founder Desk

After signing in, choose **Escritorio del fundador**. Save a private note (or select an existing one), link it to a reusable project with a next action, and save a separate draft. The outline is optional and does not import the private note. The desk does not use Gemini, publish an article, or send data to SFI. Production backups and durable storage are still needed before using it for personal material. Run the isolated integration check with `bun run test:founder`.

## Storage boundary

The current server stores its journal state and uploaded files in the local `data/` directory. This is suitable for local development and evaluation. It is not a durable multi-instance production storage layer. Choose and implement the deployment storage adapter only after selecting the hosting environment; do not assume local files persist on a hosted platform.

## Editorial integrity

The initial store is intentionally empty. The site does not preload invented articles, journey records, investigations, or evidence graph nodes. Editorial illustrations are labelled as illustrations, not documentary evidence.


## Founder Command Center

Open the authenticated Author Console. The **Command Center** tab reuses the current journal, project and evidence records and adds a private action / decision / contrast archive. The diagram is a derived visualization, not mathematical or physical field measurement. A personal contrast is DECLARED, not a canonical institutional RETURN.

- Create and close actions, link them to an existing project, register decisions and retain successive contrasts without replacing the original expectation.
- Public SFI queries use a fixed, server-side allowlist of non-mutating tools on the existing public MCP gateway. Explicitly entered public search terms are sent; private purpose, notes, drafts, decisions, and relationship records are never sent automatically. A fulfilled retrieval does not certify its contents. Failed, blocked and interrupted reads remain distinct.
- The optional Agentic Observatory reads SFI's canonical Cognitive Runtime projection at `GET /api/external/v1/cognitive-runtime` with an existing dedicated `observe` credential supplied on the server through `SFI_OBSERVER_TOKEN`. It shows instrument-reported agent status, last execution, and recent event metadata, not hidden reasoning or raw payloads. It does not launch agents, grant new authority, or persist institutional telemetry. Dot execution remains conditional on its own already-authorized SFI capability and observable receipts.
- Data is saved in the private `command-store.json` in the same data directory as the journal. It does not cross the public bridge. `JOURNAL_DATA_DIR` optionally points to an absolute persistent volume; the default is the existing local `data/`. Single-process deployment only until a shared transactional storage adapter is implemented. Production durability requires the host's persistent volume, backups, and restore verification. Never use this repository to store real personal records.
- Run `bun run test:command` and `bun run test:founder`. These exercise fictional local data and a local HTTP fixture for the SFI protocol, **not** SFI production. No new SFI permissions, kernel or canon changes are included.

## The Daily Field

The private Founder Command Center includes a cinematic image pair with daily, contextual and time-of-day modes. Context uses only recorded action statuses, not inferred mental or emotional states. Each visual is an artistic interpretation, never documentary evidence. The archive is distinct from the Evidence Vault and is never exposed in RSS or public state. The founder can import multiple pictures or a `WHA_DAILY_FIELD_V1` private JSON package; existing imported content is deduplicated by SHA-256. Original files remain in the founder's Drive. Selection is stable for the local Mexico City date and updates while the private console is open. No private Drive sharing or public image URLs are required.

## Durable production storage

The deployment uses a dedicated PostgreSQL database, not the institutional SFI data plane. Initialize the schema from `docs/deployment/schema.sql`. Set `WHA_DATABASE_URL` through deployment secrets (not in Git). The archive uses optimistic revision checks, so two writers cannot silently overwrite each other. Daily Field and other media bytes are persisted in the private database; files are served only through authenticated routes except deliberately published editorial media. Author login is globally rate-limited in the database when using remote storage. With Vercel and no configured database, writes fail closed. In production the media upload limit is 3.5 MB; Daily Field accepts optimized 1 MB images. The local disk adapter remains for development or a dedicated single-process persistent volume.

The original author session and public/author UI are preserved. Run `bun run test:daily` in addition to the existing checks. The public status endpoint checks the storage connection; production verification must also exercise private login, actual durable image reads, read-after-write, and anonymous isolation. Database recovery history is provider-limited; export/back up the private archive separately before important personal use.

Vercel deployment uses the Vite output and one Express API handler. No secrets, credentials, private archive or Drive original images belong in source control.

## Private agents / Manhattan

Agent Studio now runs bounded private tasks using the existing Gemini provider. Explicit consent is required per manual brief. Search roles receive only that brief; no journal history or SFI credentials are sent. Candidate text, provider grounding links, attempt status and review are retained in the existing private command archive; no publication or canonical RETURN occurs. SFI telemetry reuses the existing observe-only connector. The new `agentDesk` property is included in the existing private command export, without a new database table.

The Vercel cron calls the authenticated endpoint once daily at 14:00 UTC. Set a random `CRON_SECRET` (at least 32 characters) and enable the schedule in Agent Studio. The schedule is off by default, makes at most one attempt per New York day, and uses a fixed aggregate NYC 311 query over the previous seven complete local days, without Gemini or private data. The daily result is a source-reported observation and an unverified candidate, not a measure of real incident prevalence. Manual Gemini calls may consume provider quota. No evidence of a deployed schedule, real Gemini execution or SFI observation follows merely from configuration. If hosting outside Vercel, configure an equivalent authenticated scheduler. New model overrides use `WHA_AGENT_MODEL`. Failed attempts, missing sources, and interrupted runs are visible; results must be reviewed as private candidates.

**Immediate Manhattan observation:** the signed-in author can select **Observar Manhattan ahora** in Agent Studio, independently of Gemini and the daily schedule. The same fixed aggregate read is reused and successful results are deduplicated per New York day across on-demand and scheduled runs. This does not turn the scheduler on or publish anything. A failed on-demand attempt is retained; the scheduled attempt may still run if enabled.


### Institutional research exchange
The authenticated author can release a public-source agent run as a research packet or revoke it. The authenticated MCP endpoint exposes released packets and submissions. Private records are available only to the verified, explicitly allowlisted founder client with the applicable application grant. Candidate submissions require evidence URLs, limitations and an explicit RETURN plan. An agent with separate SFI authorization may relay a packet to the SFI Method Lab and attach its receipt to a candidate. This is a relay, not a direct SFI service account; neither publication nor institutional adoption is automatic. The author can review and prepare a dispatch through the existing editorial workflow.


### Manhattan temporal contrast
The daily scheduler retains the baseline and automatically compares its leading category with the equivalent preceding seven days using two fixed NYC 311 aggregate queries. Existing public baseline runs can be contrasted on demand. Contrast is persisted separately, and can be released as a distinct research packet only with explicit consent. Counts are descriptive; late ingestion, coverage, duplicates and causality remain unknown. Failed or interrupted contrasts can be retried; completed contrasts are idempotent.

### Editorial review of incoming research
In Research Exchange, the founder can inspect the originating released packet and retain successive private dispositions (develop, needs evidence, archive), each with a reason. Reviews are append-only and idempotent by request ID; the candidate's original content, digest and DECLARED status remain unchanged. Archiving is an editorial disposition, not deletion or revocation. Reviews are exposed to the verified founder client with research:write and do not create an institutional RETURN or publish. An editorial draft remains a separate action.

### FreeAI model selection and public-material analysis
Set the server-only FREEAI_API_KEY secret. In Research Exchange select an active released public observation and approve its explicit transfer to FreeAI. Only its content and public source links are sent through the documented free OpenAI-compatible API. The model response and provider-reported model are saved as a DECLARED private candidate for review, never as verified evidence or institutional RETURN. FreeAI may forward prompts to providers that train on them. Research Exchange and Agent Studio expose selected IDs from the official free catalog. Agent Studio requires explicit public-only consent; it never reads journal entries and does not perform live search with FreeAI. Gemini remains available for grounded search when configured. The separate authenticated connectivity probe sends a fixed public test only and reports the actual responding model. No automatic fallback, private archive disclosure, or institutional RETURN. Without a token the operation is blocked; a configured token is not proof of a working model.



### WELL_ROOT founder delegation and editorial taxonomy

OAuth identifies the configured verified founder and exact registered client. Supabase identity scopes remain email/profile; WELL application grants are enforced by the server on tool discovery AND invocation. Optional WHA_MCP_SCOPES restricts the founder client's application grants (unset = full founder delegation; empty = all revoked). No grant or secret may be modified through MCP. Public release, withdrawal and execution have explicit confirmation or provider consent. Audit receipts record tool name and state, not private payloads; they are retained in the existing journal archive and visible in the Author Console. A returned response is not proof of independent validation.

The public navigation has distinct destinations: The Life (released excerpts), The Work (Manhattan inquiry), The Experiments (released experiment nodes), The Dispatches (articles), The Wall (released evidence graph), Open, With Context (editorial boundary), plus Chronology. Editorial topics apply only to dispatches; older category values are mapped for filtering without overwriting the original records. Private drafts and media stay private until publication. The Author Console and MCP share the same journal, draft, media and publication operations. MCP uploads accept base64 up to 1 MiB; use the console for larger supported files.

SFI handoffs prepared through WELL remain private candidates until a separately authorized SFI client actually submits them. The WELL credential does not inherit institutional SFI write authority.
