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
