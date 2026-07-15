# Índice Técnico

Este directorio contiene documentación de mantenimiento. La presentación, instalación rápida y comandos principales permanecen exclusivamente en el [`README.md`](../README.md) de la raíz.

## Guías

| Documento | Alcance |
| --- | --- |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Componentes, flujo de datos y límites del runtime. |
| [`DEVELOPMENT.md`](DEVELOPMENT.md) | Entorno, comandos y flujo de cambios. |
| [`PRESETS_AND_PRIVACY.md`](PRESETS_AND_PRIVACY.md) | Variantes locales, esquema JSON y protección de datos. |
| [`LINKEDIN_ASSISTANT.md`](LINKEDIN_ASSISTANT.md) | Operación, privacidad, backups y límites del asistente. |
| [`OPPORTUNITY_RADAR.md`](OPPORTUNITY_RADAR.md) | Captura, priorización, adaptación del CV y seguimiento de postulaciones. |
| [`CODEX_LINKEDIN_WORKFLOW.md`](CODEX_LINKEDIN_WORKFLOW.md) | Instrucciones genéricas para futuras revisiones asistidas. |
| [`PDF_EXPORT.md`](PDF_EXPORT.md) | Generación ATS con Chromium y contrato del endpoint. |
| [`TESTING.md`](TESTING.md) | Estrategia de verificación y dependencias externas. |
| [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) | Control previo a commit, push o entrega. |

## Principios

1. Ningún dato personal real debe estar en archivos versionados.
2. El PDF se considera válido solo si su texto puede extraerse correctamente.
3. Las variantes por postulación son datos locales, no constantes de React.
4. La plantilla pública y las pruebas usan exclusivamente información ficticia.
5. `README.md` es la entrada del proyecto; `docs/INDEX.md` solo organiza referencias técnicas.
6. El asistente prepara cambios, pero LinkedIn siempre se edita y guarda manualmente.
7. El Radar nunca lee LinkedIn ni envía postulaciones; el usuario controla toda apertura y envío.
