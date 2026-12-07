# Auto-Merge & Auto-Revert Workflows

Estos workflows automatizan la integración continua y el rollback en la rama `main`, implementando la decisión del operador (2026-07-11) de que el código puede integrarse sin revisión humana. El verdadero control de calidad lo realizan los tests (e2e, build) y este auto-revert en caso de fallos post-deploy.

## Qué reemplaza a la revisión humana
- **Tests pre-merge (Khora OK):** Valida que el código pasa build y pruebas de extremo a extremo. Es un check requerido.
- **Auto-Merge on Success (`auto-merge-on-open.yml`):** Reacciona cuando los tests (Khora OK) pasan con éxito. Revisa el PR asociado: si la rama está desactualizada respecto a `main` (BEHIND), el script de forma automática actualiza la rama (update-branch) y aborta ese ciclo (lo que reanuda los tests en el nuevo commit). Si ya está actualizada y lista, realiza el merge (`squash`) a `main` y elimina la rama.
  - *Contexto de arquitectura:* Este script reemplaza al auto-merge nativo de GitHub, debido a que en el plan de organización libre/privado las protecciones de rama requeridas que bloquean el auto-merge no están disponibles o provocan un bloqueo indefinido si hay conflictos de update branch.
- **Post-Deploy Smoke Test & Auto-Revert (`post-deploy-smoke.yml` & `auto-revert-on-smoke-fail.yml`):** Tras el auto-merge y el despliegue, el smoke test verifica la disponibilidad en producción. Si se confirma un fallo atribuible al SHA exacto publicado, auto-revert revalida evento automático del mismo repositorio, Deployment Production, main y alias canónico antes de revertir ese commit. No revierte fallos manuales, carreras, red, procedencia ambigua, merge/root ni cambios de sus propias guardas.

## Cómo leer los fallos

### Fallo en Auto-Merge on Success
- Si el workflow falla, revisa los logs del script.
- Un escenario común es que un intento de actualización de rama falle por conflictos de git (si la rama base no hace un merge limpio hacia el PR). En ese caso, requerirá resolución de conflictos manual.
- El script se omite silenciosamente y pasa de forma exitosa si el PR es un draft o apunta a una rama distinta de `main`.

### Auto-Revert on Smoke Fail

Revalida fallo y procedencia con la comprobación común antes de `git revert SHA`. Push no forzado; tras confirmar SHA revertido en main, despacha workflow productivo existente (push de GITHUB_TOKEN no lo dispara automáticamente). Un job verde puede significar omisión segura, no necesariamente reversión. Incertidumbre, conflictos y cambios de guardas requieren recuperación revisada; no se fuerza reversión.
