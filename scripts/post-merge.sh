#!/bin/bash
set -e
pnpm install --frozen-lockfile
# 「pnpm --filter db push」は外した（2026-12-21）。lib/db の定義は空なので、
# 本番DBに対して動くと交通費アプリの表（アプリが自分で作る）を消そうとするおそれがあるため。
