# 交通費精算アプリ (kotsuhi-portal)

Next.js製の交通費精算アプリ。2026-12-21 から、GitHubリポジトリ (smartcodes-sakaino/employee-management) はこのReplitプロジェクトと同じ形(アプリは `artifacts/employee-management/`)になった。コードはPCで直してGitHubのmainへpushし、Replitでは `git pull` で取り込む。Replitの中でアプリのコードを直したときも、コミットしてGitHubへpushし、PCとずれないようにする。

- 場所: `artifacts/employee-management/`(npm管理・pnpmワークスペース外のスタンドアロンNext.jsアプリ)。反映の流れはその `README.md` を参照
- 2026-07に取り込んだときの元コードの控え `.migration-backup/` は2026-12-21に消した(中身はGitの履歴 09371e2 に残っている)
- データストア: ReplitのPostgreSQL(`DATABASE_URL`)。表はアプリが最初の接続で自分で作る(2026-12にGoogle Sheetsから移行)。認証: NextAuth + Google OAuth(tcdigital.jpドメイン制限)
- **`lib/db`(Drizzle)の `push` を本番DBに対して実行しないこと**。`lib/db` の定義は空なので、交通費アプリの表を消そうとするおそれがある。そのため `scripts/post-merge.sh` からも外した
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
