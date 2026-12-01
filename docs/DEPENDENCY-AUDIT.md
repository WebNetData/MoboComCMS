# Production dependency baseline — updated 2026-12-01

The deployable baseline (pinned in `package.json`, exact graph in `package-lock.json`):

- Next.js `16.4.6`. Owner decisions: [stack 2026-10-19](agent/PLATFORM_DECISIONS.md) and "Next.js 16.4.6 — 2026-11-10" in the same file.
- React / React DOM `19.3.1`
- NextAuth `4.24.15`. Its published peer range is `next: ^12.2.5 || ^13 || ^14 || ^15 || ^16`, so it supports Next.js 16 without a forced peer.
- TypeScript `7.0.2` (native compiler)
- Prisma / `@prisma/client` `5.22.0`
- Node.js `22` in the production Docker image (`node:22-bookworm-slim`). `engines.node` accepts `>=20.9 <25`.
- Overrides: `postcss 8.5.28`; `nodemailer` follows the direct dependency.
- Security maintenance: `sharp 0.35.6`, `sanitize-html 2.18.2`, `nodemailer 10.1.4`, `mailparser 3.15.1`, `basic-ftp 6.2.6`; the lock resolves `source-map-js 1.3.0` and `ip-address 10.7.7`. NextAuth remains `4.24.15`.

The application uses the asynchronous request APIs (`cookies`, `headers`, route `params` and page `searchParams`). Since Next.js 16, `src/proxy.ts` replaces the middleware.

## History

Until 2026-10-19 the baseline stayed on Next.js 15.5 because the NextAuth v4 line had not yet published Next.js 16 in its peer range. That reason no longer holds (see the peer range above). The owner moved the stack to Next.js 16.4.2, then to the 16.4.6 patch on 2026-11-10.

## Update policy

- Keep dependencies pinned in `package.json` for production builds.
- Keep the matching `package-lock.json` committed. Local and Docker builds use `npm ci`, so releases install the exact dependency graph that passed validation.
- Review Next.js/React/Auth security releases before every production release.
- Run `npm run release:check` and `npm run build:postgres` before promotion.
- Dependency major upgrades belong in a dedicated release, not mixed with a payment or database migration.
- A NextAuth v5 / Auth.js move is a separate, planned change: it would replace the providers and session callbacks in `src/modules/identity/auth.ts`.

Audit 2026-11-10 (item 10): versions above were read from `package.json` and the installed `node_modules` (`next 16.4.6`, `next-auth 4.24.15` with the peer range quoted).

Audit 2026-12-01: installed production audit changed from eight affected package entries (two high, six moderate) to zero; full development-inclusive audit also reports zero. Native Linux image encode/decode and multipart email compose/parse passed. This is advisory coverage at the time of the check, not an assurance of absent vulnerabilities. [Security scope, remaining findings and executed evidence](agent/audits/2026-12-01-security-release.md).
