# WELL, HERE WE ARE. ↔ SFI Journal Bridge

This bridge lets SFI receive two deliberately bounded kinds of information from the journal:

1. Repository progress: commit SHA, branch, and changed file paths. It does not claim that code was deployed or operationally validated.
2. Public publications: articles returned by the journal's public `GET /api/state` endpoint. Drafts and private journey notes are not transferred.

WELL, HERE WE ARE. remains the editorial source of truth. SFI receives append-only records in its dedicated `WHA` event logbook. Ingestion does not publish from the journal, alter journal content, validate research claims, or promote anything to SFI canon.

## Required configuration

In the WELL, HERE WE ARE. GitHub repository:

- Repository secret `SFI_JOURNAL_BRIDGE_TOKEN`: a dedicated SFI external credential.
- Repository variable `SFI_BASE_URL` (optional): defaults to `https://www.systemfriction.org`.
- Repository variable `WELL_HERE_WE_ARE_BASE_URL`: canonical public deployment URL of the journal; required for publication imports.

In SFI's deployment environment, register the same token in `SFI_EXTERNAL_API_KEYS_JSON` with the scope `journal:write`. Use a dedicated token, not a general-purpose credential:

```json
{
  "LONG_RANDOM_TOKEN": {
    "label": "WELL HERE WE ARE journal bridge",
    "role": "agent",
    "actorId": "external:well-here-we-are",
    "scopes": ["journal:write"]
  }
}
```

The SFI endpoint is `POST /api/external/v1/journal`. It validates the event type, applies field allowlists, hashes a stable command identity, rejects conflicting retries, and writes through SFI's existing epistemic event store. A successful HTTP response is the SFI persistence receipt.

## Operation

- A push to `main` affecting application source registers a repository-progress event.
- A scheduled run every six hours, or a manual run, reads the journal's public state and imports published articles.
- Retries are idempotent. The same command identity cannot silently overwrite a prior record.
- The bridge does not send raw private journal entries, author credentials, media files, local store files, or unpublished drafts.

## Important boundary

The current journal application stores its operational archive and uploads on the server filesystem. This bridge does not repair or certify the durability of that application storage. The SFI event ledger is a separate institutional receipt, not a replacement for the journal's own archive.
