# WELL, HERE WE ARE. · MCP configuration

## Observed production locations
MCP URL: https://well-here-we-are-systemfrictioninstitute.vercel.app/api/mcp
OAuth provider: https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1
Authorize: https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1/oauth/authorize
Token: https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1/oauth/token
Discovery: https://zmeiyplepsnsawrpsdyy.supabase.co/.well-known/oauth-authorization-server/auth/v1
Consent UI: https://well-here-we-are-systemfrictioninstitute.vercel.app/oauth/consent
Resource metadata: https://well-here-we-are-systemfrictioninstitute.vercel.app/.well-known/oauth-protected-resource

## Permissions actually implemented
- public_state: published journal state only.
- submit_proposal: draft/proposal persisted as private DECLARED note for founder review.
- No publishing, payments, repository writes, deleting, or private note reads.

## REQUIRED before connection
1. Create a Supabase Auth user (Authentication > Users) with verified email and a strong password.
2. Configure Supabase Authentication > URL Configuration Site URL = https://well-here-we-are-systemfrictioninstitute.vercel.app. In OAuth Server set consent path /oauth/consent.
3. Register a confidential OAuth app for ChatGPT, callback copied verbatim from ChatGPT. Use client_secret_basic, PKCE and existing OAuth endpoints.
4. In Vercel Production environment provide WHA_MCP_ALLOWED_EMAIL (verified founder email), WHA_MCP_OAUTH_CLIENT_ID (registered client ID), SUPABASE_PUBLISHABLE_KEY (project publishable key), VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. Keep the OAuth client secret only in ChatGPT.
5. Redeploy and test unauthorized POST returns 401 plus WWW-Authenticate; then authorize through ChatGPT and test both MCP tools.

## Truth boundaries
Vercel READY status is not proof of successful OAuth login, database persistence or tool invocation.
The earlier WHA_MCP_TOKEN belongs to an obsolete fixed-token flow. It is not used by this OAuth implementation and may be removed once verified.
Neon is not touched.
