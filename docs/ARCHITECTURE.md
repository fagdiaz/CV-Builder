# Arquitectura

## Resumen

CV Builder es una aplicación React de una sola página. Vite aporta el servidor de desarrollo, el build y servicios locales de solo lectura para datos privados, además de la generación PDF.

```text
Editor React
  -> estado CVData
  -> localStorage
  -> vista A4 ResumePreview
  -> POST /api/export-pdf
  -> Playwright / Chromium
  -> PDF A4 con texto y enlaces reales

presets.local/*.json
  -> GET /api/local-presets (solo loopback)
  -> validación en el navegador
  -> biblioteca local de variantes

CVData / workspace importado / linkedin.local/*.json
  -> adaptador y sanitización versionada
  -> snapshot actual independiente + borrador objetivo
  -> diff + auditoría + pasos guiados
  -> localStorage y descargas de backup
  -> portapapeles + apertura simple de URL configurada

CVData / texto pegado / opportunities.local/*.json
  -> extracción, recencia y deduplicación deterministas
  -> comparación con evidencia + prioridad explicable
  -> borrador de CV inmutable + Application Pack
  -> localStorage, backups y exportación PDF existente
```

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Estado principal, acciones, persistencia y selector de variantes. |
| `src/types/resume.ts` | Contrato TypeScript del CV. |
| `src/utils/cvData.ts` | Sanitización, esquema de presets y claves de almacenamiento. |
| `src/data/initialData.ts` | Plantilla pública ficticia. |
| `src/components/editor/` | Formularios de edición. |
| `src/components/resume/ResumePreview.tsx` | Documento visual, paginación y enlaces. |
| `scripts/localPresetsPlugin.ts` | Lectura local y no cacheable de JSON privados. |
| `scripts/localJsonFiles.ts` | Política compartida para endpoints JSON privados de solo lectura. |
| `scripts/atsPdfPlugin.ts` | Endpoint PDF y ciclo de vida de Chromium. |
| `scripts/exportPresetPdf.mjs` | Exportación CLI de un preset arbitrario. |
| `scripts/analyzeAtsPdf.mjs` | Auditoría CLI del texto extraído. |
| `tests/ats-pdf.test.mjs` | Prueba integral con una identidad ficticia. |
| `src/features/linkedin/` | Dominio, persistencia, editores y flujo guiado de LinkedIn. |
| `scripts/localLinkedInPlugin.ts` | Descubrimiento local de workspaces privados, solo lectura. |
| `tests/linkedin.test.mjs` | Lógica y recorrido integral del asistente con fixture ficticia. |
| `src/features/opportunities/` | Dominio, captura, bandeja y preparación de postulaciones. |
| `scripts/localOpportunitiesPlugin.ts` | Descubrimiento de workspaces privados del Radar, solo lectura. |
| `tests/opportunities.test.mjs` | Pruebas de dominio, seguridad y recorrido integral del Radar. |

## Datos

`CVData` mantiene una sola columna semántica con datos personales, perfil, experiencia, educación, cursos, proyectos, competencias e idiomas. Los elementos repetibles poseen `id` y un indicador opcional `hidden`.

`PersonalInfo.whatsapp` es opcional. Cuando está definido, el número visible enlaza a `https://wa.me/<numero>`; en caso contrario usa `tel:<telefono>`.

Todo JSON externo pasa por `sanitizeCVData` o `parsePreset`. La sanitización limita longitudes, normaliza separadores ATS y descarta estructuras desconocidas.

## Persistencia

| Clave | Contenido |
| --- | --- |
| `cv_builder_current_cv` | CV que está siendo editado. |
| `cv_builder_local_presets` | Variantes creadas o importadas en ese navegador. |
| `cv_builder_accent_theme` | Tema editorial seleccionado. |
| `cv_builder_linkedin_workspaces_v1` | Workspaces LinkedIn sanitizados. |
| `cv_builder_active_linkedin_workspace_v1` | Workspace LinkedIn activo. |
| `cv_builder_linkedin_preferences_v1` | Preferencias versionadas del asistente. |
| `cv_builder_opportunity_workspaces_v1` | Workspaces sanitizados del Radar. |
| `cv_builder_active_opportunity_workspace_v1` | Workspace activo del Radar. |
| `cv_builder_opportunity_preferences_v1` | Vista, filtros y oportunidad activa. |

El almacenamiento del navegador mejora la continuidad, pero no reemplaza a un backup JSON.

Los workspaces usan un modelo de datos v2 aunque las claves de `localStorage` conservan el sufijo `_v1` para mantener compatibilidad. El esquema migra v0/v1, rechaza versiones futuras y guarda preferencias de vista, sección, paso y filtro por separado.

## Límites Del Runtime

La edición y la impresión nativa funcionan en un hosting estático. `/api/export-pdf`, `/api/local-presets`, `/api/local-linkedin-workspaces` y `/api/local-opportunity-workspaces` requieren el runtime Node de Vite o una implementación equivalente. Los endpoints privados validan conexión loopback, `Host`, `Origin` y `Sec-Fetch-Site`; no habilitan CORS.

Los presets y workspaces locales se leen en tiempo de ejecución desde el sistema de archivos; no participan del grafo de imports y no quedan incluidos en `dist/`. La lectura resuelve la ruta real del directorio, exige archivos regulares, rechaza symlinks y aplica límites de cantidad y tamaño antes y durante la lectura. Ambos endpoints son deliberadamente de solo lectura. La persistencia durable se resuelve mediante descargas JSON para evitar exponer una superficie de escritura local.

El módulo LinkedIn se carga de forma diferida desde `App.tsx`. Sus modelos, validadores, adaptador `CVData -> LinkedInProfileDraft`, motores de diff y alineación no dependen de React. El snapshot `current` representa exclusivamente lo declarado por el usuario; nunca se presenta como contenido leído desde LinkedIn.

Oportunidades también se carga de forma diferida. Extracción, taxonomía, fechas, duplicados, prioridad, comparación y adaptación de CV son funciones de dominio sin React. El módulo no realiza solicitudes a LinkedIn ni contiene automatización de navegación o envío.

En escritorio, el contenedor principal queda limitado al viewport y editor y preview administran scrolls independientes. En pantallas angostas se conserva el flujo vertical. La barra principal tiene prioridad de apilado sobre los controles de visualización para evitar superposiciones durante el desplazamiento.
