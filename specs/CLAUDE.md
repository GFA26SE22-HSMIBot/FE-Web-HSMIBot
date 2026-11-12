# CLAUDE.md — Claude Code Instructions for FE-Web-HSMIBot

> Autonomous Smart Butler & Home Inspection Robot — Web Application Frontend

## Commands
- Run development server: `cd web && npm run dev`
- Run unit tests: `cd web && npm run test`
- Production build: `cd web && npm run build`
- Typecheck & Lint: `cd web && npm run lint`

## Strict Guardrails (DO NOT BYPASS)
1. **ALWAYS CREATE A NEW BRANCH FIRST (`feat/...`, `fix/...`) BEFORE COMMIT & PUSH** — NEVER commit or push directly to `main`/`master`. NEVER commit, push, or merge without the user's explicit request. Always provide a PR creation link.
2. **NEVER mock data** over real backend endpoints (`BE-HSMIBot`).
3. **NEVER trim passwords** (`password.trim()`) — preserve whitespace and comply with BCrypt 72-byte UTF-8 limit.
4. **NEVER bypass RBAC** — verify `OWNER` vs `MEMBER` permissions for actions.
5. **NEVER cache safety-critical telemetry** (E-Stop, Teleop key streams, fire/gas critical episodes).
6. **NO FOUC (Flash of Unstyled Empty Content)** — always render Skeleton Shimmer on mount; never show "No data" while loading.

## Documentation References
- Read `specs/RULES.md` for full engineering rules.
- Read `specs/ARCHITECTURE.md` for tech stack, SWR cache, and data flows.
- Read `specs/DESIGN.md` for color tokens, typography, skeleton, and modal patterns.
- Read `specs/TASKS.md` for module roadmap.
- Read `specs/PROGRESS.md` for current implementation status and resolved bugs.
- Read `specs/PRD.md` for product requirements.
- Read `specs/BACKEND_API_PROPOSALS.md` for backend API proposals & per-member permissions.
