# 陆循四个世界 Implementation Plan

> For agentic workers: execute with subagent-driven-development and test-driven-development. User has authorized complete local implementation; do not pause for plan approval.

**Goal:** A working local four-world personal site, real media, Markdown content, independent guestbooks, public subscription dashboard, private monitoring, unified administration, and portable deployment.

**Architecture:** React/Vite front end with route-owned world state and a persistent music player; a Node 24 HTTP server and SQLite database for mutations. Markdown is stored as files; server validates world, visibility and ownership before serving data. Bind local development to 127.0.0.1 only. Root entry randomizes excluding previous world, explicit paths never randomize.

**Tech stack:** Node 24 built-ins (HTTP, crypto, SQLite), React, Vite, marked, DOMPurify, KaTeX, highlight.js, raw WebGL effects. Git tracks code/content; local runtime data is ignored.

## File boundaries

- server/app.mjs, server/store.mjs, server/content.mjs: HTTP API, SQLite/auth/validation, Markdown files. Backend implementer owns server/ and tests/server*.test.mjs.
- src/App.jsx, src/pages.jsx, src/ui.jsx, src/style.css, src/effects/: public and admin front end, world lifecycle, music, fluid and image particles. Root owns these files.
- public/media/, public/media.json, scripts/import-media.py: normalized user-supplied assets, no edits to originals.
- content/{world}/: explicitly labelled site documentation/sample writing, never invented personal facts.
- tests/domain.test.mjs, src/domain.mjs: routing, randomization, friend order, public field selection.
- README.md, start-local.cmd, .gitignore, compose.yaml: local startup, backup and future VPS use.

## Tasks

- [x] 1. Inventory media and read winter caption. Import pictures and audio into deterministic world-specific paths; emit dimensions and missing audio entries. Verify manifest targets exist.
- [x] 2. Backend tests first: world validation and guestbook isolation; author token ownership; admin sessions and forbidden private endpoints; public subscription field allowlist; traversal protection; Markdown draft exclusion; import/export. Run node --test tests/server*.test.mjs to observe failures, implement, rerun green.
- [x] 3. Domain tests first: root selection excludes previous; explicit paths preserve season; friends switch ordering at count >=10; search remains world-owned. Run node --test tests/domain.test.mjs red, implement src/domain.mjs, rerun green.
- [x] 4. Build four distinct home and inner layouts, correct artwork, icon world switcher and season-specific loading/transition. Spring press-only fluid; summer full-screen art and about flip; autumn warm split archive; winter image-particle scroll opening.
- [x] 5. Connect all public pages: Markdown reader with syntax/math/TOC/footnotes/lightbox, independent guestbooks and owned edits/deletes/replies, spring friends/requests, search/archive/RSS/credits/about/changelog/404. Never invent personal claims.
- [x] 6. Connect winter public memberships and private monitoring, setup/login/logout and admin CRUD, Markdown save/publish, media manifest inspection, comment moderation, friend requests, import/export/backup. No private data returned to visitors.
- [x] 7. Production build and API integration. Run pnpm build and node --test. Start persistent local server; inspect each world, mobile, navigation, empty states, particle WebGL, fluid input and auth using browser. Fix failures and rerun appropriate checks.
- [x] 8. Spec review by a fresh reviewer, then quality/security review after spec issues resolved. Write known limits and actual validation results, provide startup instructions and running URL. Commit on a named local branch, without data/secrets or media originals.

## API contract

GET /api/session; POST /api/setup {password}; POST /api/login {password}; POST /api/logout. Setup only while no administrator exists, loopback local origin required.

GET /api/content?world=summer&lang=zh; GET /api/content/:world/:slug; PUT /api/admin/content/:world/:slug {title,body,tags,status,lang,kind,date,summary}; DELETE same.

GET /api/comments?world=spring; POST /api/comments {world,name,body,parentId}; returns {comment,authorToken}. PATCH/DELETE /api/comments/:id require X-Author-Token or admin; replies stay same world.

GET /api/friends; POST /api/friend-requests {name,url,description,avatar}; GET /api/admin/friend-requests; POST /api/admin/friends; PATCH/DELETE /api/admin/friends/:id.

GET /api/subscriptions: allowlisted public fields id,name,plan,amount,currency,startDate,endDate,category; GET /api/admin/subscriptions includes private note/account. Admin POST/PATCH/DELETE and POST /api/admin/subscriptions/:id/renew {endDate,amount}. Record only, no charge.

GET /api/admin/monitoring private settings/status, PUT accepts declared hosts and manual values; no fake live metrics. No upstream monitoring collector configured means status unconfigured.

GET /api/admin/export; POST /api/admin/import with confirmation and validated format; GET /api/admin/comments; PATCH/DELETE /api/admin/comments/:id. GET /rss/:world.xml and static production route fallbacks. API errors {error}; collections plain arrays. All mutation APIs JSON and same-origin guarded, request bodies size limited.

## Unresolved choices handled conservatively

No autumn/winter music substituted. Four avatar choices not invented. Technical articles and author biography empty until supplied; a clearly marked site usage guide can explain functions. Local first-use administrator chooses password in setup screen. No credentials in source or Git. Monitoring includes manual setup fields but does not claim live telemetry until a real agent is connected. Email notification transport stays explicitly unconfigured until user supplies details.

## Local delivery verification

2026-11-21: implemented and tested locally; detailed executed checks and external dependencies are recorded in verification.md. Kept a named local Git branch, no remote push or deployment. Docker packaging remains an untested migration aid, not a deployed result.
