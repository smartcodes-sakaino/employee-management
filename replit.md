# 交通費精算アプリ (kotsuhi-portal)

GitHubリポジトリ (smartcodes-sakaino/employee-management) をそのまま取り込んだNext.js製の交通費精算アプリ。コードは原則無変更で運用する方針。

- 場所: `artifacts/employee-management/`(npm管理・pnpmワークスペース外のスタンドアロンNext.jsアプリ)
- データストア: Google Sheets(外部DBなし)。認証: NextAuth + Google OAuth(tcdigital.jpドメイン制限)
- `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` は引用符付きで保存されているため、起動コマンドで引用符を除去してから渡している(artifact.toml参照)
- 本番では `NEXTAUTH_URL` を `REPLIT_DOMAINS` から導出(artifact.tomlのproduction run参照)。開発用は共有env変数に設定済み
- `.npmrc` の独自レジストリ(npm.flatt.tech)は無効化済み(公式npmを使用)

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
