# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run test` — run every package's `test` script (currently the api-server Vitest suite); fails loudly if any test fails
- `pnpm run build` — typecheck + build all packages + run `pnpm run test` so regressions can't sneak through the standard verification command
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/api-server run test` — run only the api-server unit tests (Vitest)
- `pnpm --filter @workspace/api-server run prune-audit-history` — prune `foundation_audit_history` rows that fall outside `AUDIT_HISTORY_KEEP_PER_CHART` (default 20) and `AUDIT_HISTORY_FAILURE_RETENTION_DAYS` (default 90)

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
