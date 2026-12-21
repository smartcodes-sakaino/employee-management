---
name: Imported Next.js app quirks
description: Durable lessons from importing the employee-management (kotsuhi-portal) Next.js app as-is and making it publishable.
---

- **Quoted secret value**: `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` is stored wrapped in double quotes. All run commands strip quotes at startup instead of modifying app code. **Why:** user preference is to keep repo code unmodified. **How to apply:** any new command using the key must strip leading/trailing `"` first (see artifact.toml), until the secret is re-saved cleanly.
- **Google OAuth cannot run in the preview iframe** — Google blocks its login page in embedded frames. Always tell the user to open the app in a new tab to log in.
- **Custom npm registry disabled**: repo `.npmrc` pointed at npm.flatt.tech; it was commented out to use the official registry. Keep it disabled.
- **Registering a hand-rolled artifact**: the proxy only routes to artifacts under `artifacts/<dir>`; a top-level app dir with `.replit-artifact/artifact.toml` registers but returns 404 through the proxy. Move the app under `artifacts/`. Also `verifyAndReplaceArtifactToml` requires the target `artifact.toml` to exist (copy the temp file there first), and the managed dev workflow's cwd is the artifact dir (no `cd` needed in the dev run command).
- **Production build must install devDependencies**: with `NODE_ENV=production` in the build env, plain `npm install` skips devDeps and `next build` fails (e.g. missing `@tailwindcss/postcss`). Use `npm install --include=dev` in the publish build command.
- **Prod NEXTAUTH_URL** is derived at runtime from `REPLIT_DOMAINS` in the production run command (in deployments it holds the published domain).
