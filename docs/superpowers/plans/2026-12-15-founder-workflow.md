# Founder workflow implementation plan

> For agentic workers: execute in order using test-driven development.

**Goal:** Save a private note, organize it under a reusable project, and prepare a separate draft.
**Architecture:** Reuse Journey entries, Author Console authentication, and the atomic journal store. Add private founder endpoints and mount a focused React panel. Keep private records outside public output.
**Tech stack:** Express, TypeScript, React, Vite; Node's test runner and isolated temporary data.
**Spec:** ../specs/2026-12-15-founder-workflow.md

- [x] Reproduce the missing authenticated workflow with an HTTP integration test.
- [x] Add private note/project/draft endpoints. Keep new fields out of public state, RSS, and the SFI bridge.
- [x] Add the Founder Desk tab; default to a blank draft or a template from project fields, never copy private note text automatically.
- [x] Verify the flow, authorization, public isolation, restart persistence, type-check and build.
