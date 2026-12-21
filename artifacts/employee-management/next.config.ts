import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // DBの接続部品は Next の束ね処理に入れず、サーバーでそのまま読み込む
  // （PGlite は中に PostgreSQL 本体のファイルを持っていて、束ねると読み込めなくなるため）
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
};

export default nextConfig;
