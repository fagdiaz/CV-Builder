# Arquitectura

## Resumen

CV Builder es una aplicación React de una sola página. Vite aporta el servidor de desarrollo, el build y dos plugins locales: lectura de presets privados y generación PDF.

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
| `scripts/atsPdfPlugin.ts` | Endpoint PDF y ciclo de vida de Chromium. |
| `scripts/exportPresetPdf.mjs` | Exportación CLI de un preset arbitrario. |
| `scripts/analyzeAtsPdf.mjs` | Auditoría CLI del texto extraído. |
| `tests/ats-pdf.test.mjs` | Prueba integral con una identidad ficticia. |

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

El almacenamiento del navegador mejora la continuidad, pero no reemplaza a un backup JSON.

## Límites Del Runtime

La edición y la impresión nativa funcionan en un hosting estático. `/api/export-pdf` y `/api/local-presets` requieren el runtime Node de Vite o una implementación equivalente. El endpoint de presets rechaza clientes que no sean loopback para evitar exponer archivos privados en la red local.

Los presets se leen en tiempo de ejecución desde el sistema de archivos; no participan del grafo de imports y no quedan incluidos en `dist/`.

En escritorio, el contenedor principal queda limitado al viewport y editor y preview administran scrolls independientes. En pantallas angostas se conserva el flujo vertical. La barra principal tiene prioridad de apilado sobre los controles de visualización para evitar superposiciones durante el desplazamiento.
