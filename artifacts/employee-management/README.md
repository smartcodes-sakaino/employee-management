# 交通費精算Webアプリ (kotsuhi-portal)

Google Form + スプレッドシート + GASで運用していた交通費(通勤・外出・熱中症アラート)精算システムのWebアプリ版。

- 要件定義: `../../../requirements.md`(リポジトリの外。PCの `交通費精算` フォルダ)
- 設計書一式: `../../../設計書/`(概要・機能・画面・詳細・非機能要件・インフラ設計はMarkdown、DB/API/外部インターフェース/テスト仕様書はGoogle Sheets)
- プロトタイプ: `../../../kotsuhi-prototype.html`

## 置き場所と反映の流れ(2026-12-21 から)

- リポジトリは Replit のプロジェクトと同じ形。アプリ本体はこのフォルダ `artifacts/employee-management/`(npm 管理の普通の Next.js)。リポジトリのルートは Replit の pnpm ワークスペースで、このアプリはワークスペースの外(`pnpm-workspace.yaml` で除外)
- 2026-07 に Replit へ取り込んだときの元コードの控え `.migration-backup/` は 2026-12-21 に消した(中身は Git の履歴 09371e2 に残っている)
- 反映の流れ:
  1. PC で直して試験・ビルドを通し、GitHub の main へ push
  2. Replit の Shell で `cd ~/workspace && git pull`(または Git ペインの Pull)
  3. 部品が増えたときは `cd artifacts/employee-management && npm install --include=dev`
  4. Replit で Republish(公開の作り直しは `.replit-artifact/artifact.toml` のとおり `npm install --include=dev && npm run build`)
- Replit 独自の設定もリポジトリに入っている: `.npmrc`(独自レジストリを外した)、`.replit-artifact/artifact.toml`(起動・ビルドの命令。秘密鍵の引用符を外す処理、本番の `NEXTAUTH_URL` を `REPLIT_DOMAINS` から作る処理)
- PC では、作業フォルダのルートで開発サーバーを起動する設定は `.claude/launch.json`(`npm --prefix artifacts/employee-management run dev`)

## 技術スタック

- Next.js (App Router, TypeScript)
- PostgreSQL(本番はReplitのPostgreSQL。2026-12 にGoogleスプレッドシートから移した。設計は `../設計書/DB設計書(PostgreSQL).md`)
  - 読み書きは `lib/db/table.ts`、テーブル定義は `lib/db/schema.ts`
  - ローカルの試験用には PGlite(PCの中だけで動くPostgreSQL)を使える
- NextAuth.js (Google OAuth, tcdigital.jpドメイン制限)
- googleapis (Google Calendar API。移行スクリプトでだけ Google Sheets API)
- Tailwind CSS

## セットアップ手順

1. `npm install`
2. Google Cloudでサービスアカウントを作成し、Calendar APIを有効化する
3. `.env.local.example` を `.env.local` にコピーし、各値を設定する。`DATABASE_URL` は本番なら `postgres://...`(ReplitでPostgreSQLを追加すると入る)、ローカルの試験なら `pglite:./.pglite`
4. テーブルはアプリの最初の接続で自動で作られる(手で作るなら `npm run setup:db`。何度実行しても安全)
5. Google Cloud ConsoleでOAuthクライアントを作成し、`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` を設定する
6. 社員マスタに、少なくとも自分自身(社員番号・氏名・メールアドレス・ロール=admin)を1件登録する(初回ログインの照合に必要): `npm run add:employee -- <社員番号> <社員コード> <氏名> <メールアドレス> admin`
7. `npm run dev` で起動し、Googleでログインする

## スプレッドシートからの移行(2026-12、1回だけ)

- `npm run migrate:sheets` … 試し運転。シート「DB用」を読むだけで、件数・形をそろえた値・重複を表示する
- `npm run migrate:sheets -- --apply` … `DATABASE_URL` のDBへ書き込み、読み直してシートと一致するか確かめる(移す先が空でないときは止まる。やり直しは `--replace`)
- 移行には `GOOGLE_SERVICE_ACCOUNT_*` と `SYSTEM_DB_SPREADSHEET_ID` が要る。移行が済んだら `lib/google/sheets.ts`・`lib/google/schema.ts`・`scripts/setup-sheets.ts` は消してよい

## 試験

- `npm run test:db` … 使い捨てのDB(メモリ上)で、社員・受付・下書き・申請〜集計・取り消しなどの読み書きを通す
