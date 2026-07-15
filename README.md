# CV Builder

Editor de currículums en React, TypeScript y Vite con vista A4, variantes locales y exportación PDF compatible con ATS.

## Funcionalidades

- Edición visual de datos personales, perfil, competencias, proyectos, formación y experiencia.
- Vista previa A4 responsive con estilos de impresión.
- Exportación PDF mediante Playwright y Chromium, sin rasterizar el texto.
- Enlaces PDF reales para correo, teléfono o WhatsApp, perfiles y proyectos.
- Importación y exportación de datos JSON.
- Biblioteca de variantes locales para adaptar el CV a distintas postulaciones.
- Asistente local para preparar y seguir actualizaciones manuales de LinkedIn, con snapshot verificable, modo compacto y backups.
- Radar local para capturar, priorizar y preparar postulaciones sin scraping ni envíos automáticos.
- Precargas privadas fuera del control de versiones.
- Prueba automatizada sobre el texto extraído con `pdftotext`.

## Inicio Rápido

Requisitos: Node.js 20.19+ o 22.12+, npm 10 o superior y Chrome o Edge instalado.

```powershell
npm install
npm run dev
```

Vite informará la URL local, normalmente `http://localhost:5173`.

Para una instalación reproducible en CI o desde un clon limpio:

```powershell
npm ci
```

## Datos Privados

Los datos reales no forman parte del código fuente. Las variantes del CV se guardan en `presets.local/`, los workspaces de LinkedIn en `linkedin.local/` y los del Radar en `opportunities.local/`; Git ignora todo su contenido excepto cada `.gitkeep`.

```text
presets.local/
  .gitkeep
  desarrollador-backend.json        # privado, ignorado
  analista-funcional-jr.json         # privado, ignorado
```

Al ejecutar Vite desde esta computadora, la aplicación descubre esos archivos mediante un endpoint restringido a loopback. Los JSON no se importan al bundle ni se copian a `dist/`.

Existe un formato ficticio y publicable en [`examples/preset.example.json`](examples/preset.example.json). El flujo completo está documentado en [`docs/PRESETS_AND_PRIVACY.md`](docs/PRESETS_AND_PRIVACY.md).

El asistente de LinkedIn mantiene un snapshot declarado por el usuario, un borrador independiente, diferencias, auditoría y pasos de actualización. El snapshot distingue contenido vacío, provisional y verificado manualmente. Solo copia texto y abre la URL configurada: no inicia sesión, inspecciona ni modifica LinkedIn. Consulta [`docs/LINKEDIN_ASSISTANT.md`](docs/LINKEDIN_ASSISTANT.md).

El Radar de Oportunidades procesa únicamente texto y archivos entregados por el usuario. Extrae datos con reglas transparentes, compara evidencia del CV, crea una variante privada y prepara mensajes editables; abrir o copiar nunca equivale a enviar. Consulta [`docs/OPPORTUNITY_RADAR.md`](docs/OPPORTUNITY_RADAR.md).

## Comandos

| Comando | Propósito |
| --- | --- |
| `npm run dev` | Inicia el entorno de desarrollo. |
| `npm run build` | Valida TypeScript y genera `dist/`. |
| `npm run preview` | Sirve localmente el build de producción. |
| `npm run lint` | Ejecuta ESLint. |
| `npm run test:pdf` | Genera un PDF ficticio y audita texto, fuentes, A4 y enlaces. |
| `npm run test:linkedin` | Valida esquema, privacidad, diff y el flujo integral del asistente. |
| `npm run test:opportunities` | Valida dominio, seguridad, persistencia y flujo integral del Radar. |
| `npm run export:preset -- <preset.json> [salida.pdf]` | Exporta cualquier variante JSON. |
| `npm run analyze:ats -- <archivo.pdf> [preset.json]` | Extrae y valida el texto de un PDF. |

Ejemplo publicable:

```powershell
npm run export:preset -- examples/preset.example.json artifacts/preset-example.pdf
npm run analyze:ats -- artifacts/preset-example.pdf examples/preset.example.json
```

## Documentación

El índice técnico está en [`docs/INDEX.md`](docs/INDEX.md). Incluye arquitectura, desarrollo, privacidad, exportación PDF, pruebas y checklist de entrega.

## Privacidad Antes Del Push

```powershell
git check-ignore -v presets.local\desarrollador-backend.json
git status --short
git diff --check
```

No uses `git add -f` sobre `presets.local/`. Los artefactos generados en `artifacts/`, el build `dist/`, dependencias y archivos de entorno también están excluidos por `.gitignore`.
