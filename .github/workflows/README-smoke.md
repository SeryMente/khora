# Post-Deploy Smoke Test

El smoke adicional y el despliegue principal reutilizan `.github/scripts/verify-khora-live.mjs`. Dominio único: `https://khora-web.vercel.app`. El recibo público `ep-main-live.json` debe acreditar rama main, esquema y SHA exacto antes y después de verificar la raíz. HTTP 200 con marcador Khora/VER-1 o redirección local esperada a autenticación es saludable. Tres respuestas 404/5xx atribuibles al mismo SHA constituyen fallo confirmado. Transporte, 401/403/429, respuesta inesperada o procedencia ausente/cambiada son indeterminados: nunca justifican reversión automática. Ejecución manual diagnóstica; eventos Production obsoletos omitidos. No registrar cuerpos, cookies ni secretos.

CI prueba la comprobación común. Reversión independiente: [README-auto-merge-revert.md](README-auto-merge-revert.md).
