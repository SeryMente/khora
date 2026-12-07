# Deploy to Production Workflow

This workflow automates the deployment of the `khora-web` application to Vercel upon pushing to the `main` branch.

## Required GitHub Secrets

- `VERCEL_TOKEN`: Vercel personal access token for deployment.
- `VERCEL_ORG_ID`: Vercel team/organization ID.
- `VERCEL_PROJECT_ID`: Vercel project ID for `khora-web`.

If any are missing, the workflow will fail to deploy but will not prevent pushing to `main`.

## Database migration boundary

Database schema migrations are released separately through the Neon migration procedure: prepare on a temporary branch, run the application's read-only/schema guards there, then apply to the production branch and verify by read-back before deploying code that depends on the schema.

The deploy runner deliberately does **not** retrieve `DATABASE_URL` from Vercel. Vercel Secret values are not readable through `vercel pull` or `vercel env run`; the CLI replaces them with `[SENSITIVE]` or omits them. Passing those placeholders to a database client is invalid and can cause DNS errors. Do not downgrade database credentials to plain/config variables to make CI migrations work.

The production workflow uses `vercel pull` only to link the project settings, then runs `vercel deploy --prod` **without `--prebuilt`**. Vercel performs the build in its remote builder, where the actual production Secrets and System Environment Variables are available to `prebuild` checks (including the B2 authorization preflight). Do not replace this with local `vercel build` + `vercel deploy --prebuilt`: Vercel documents that prebuilt deployments lack System Environment Variables at build time. The workflow submits the deployment with `--no-wait`, then follows its exact URL using `vercel inspect --logs --wait --timeout=50m`; this avoids the CLI inspection's short default wait window while allowing up to the documented 45-minute Vercel build maximum.

The existing `khora-web/scripts/migrate-runtime.mjs` remains available for a controlled environment that already has a valid `DATABASE_URL` in its process environment. It is not invoked by this deploy workflow. Before any production deployment that introduces a schema dependency, apply and verify the required migration through Neon first. The runtime migrations in `migrate-runtime.mjs` (023–029 and 032) were checked on production on 2026-11-30; migration 034 was also applied and verified.

## Race conditions

If a manual deployment via the Vercel CLI (`npx vercel --prod`) runs simultaneously with this GitHub Action, both deployments can coexist because Vercel does not enforce a shared lock. Prefer the automated GitHub Actions deployment. A manual deployment does not automatically trigger the post-deploy smoke tests unless a corresponding GitHub Deployment status is also created.

## Exactitud del alias y reversión

La inspección autenticada del deployment inmutable comprueba que termina el build. La procedencia exacta y salud se verifican en el alias canónico (recibo EP-IN-080), no a través de una URL inmutable protegida por Vercel Authentication. Se reconsulta main y se permite un intervalo acotado para la asignación del alias. No se crean enlaces de acceso, se desactiva SSO ni se exige un bypass de protección. El workflow sólo ejecuta en main, también al despacharse manualmente. Auto-revert revalida el mismo SHA productivo y no revierte commits distintos, merge/root, reversión previa o cambios de sus propias guardas. El manifiesto preserva alcance y evita duplicar rutas por prefijo ./; verificarlo antes de publicar.
