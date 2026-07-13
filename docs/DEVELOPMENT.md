# Desarrollo

## Requisitos

- Node.js 20.19+ o 22.12+.
- npm 10 o superior.
- Chrome o Edge para la generación PDF.
- Poppler para las pruebas ATS completas.

## Instalación

```powershell
npm ci
npm run dev
```

`npm install` también es válido cuando se modifican dependencias. En un clon limpio o en CI se recomienda `npm ci` porque respeta exactamente `package-lock.json`.

## Flujo De Cambio

1. Ejecutar `git status --short` y respetar cambios existentes.
2. Implementar el cambio sin agregar datos reales a archivos versionados.
3. Ejecutar `npm run lint` y `npm run build`.
4. Ejecutar `npm run test:pdf` cuando se modifica contenido, estilos A4, fuentes, enlaces, presets o exportación.
5. Revisar `git diff --check` y el estado final.

## Comandos De PDF

```powershell
npm run export:preset -- presets.local/mi-variante.json artifacts/mi-cv.pdf
npm run analyze:ats -- artifacts/mi-cv.pdf presets.local/mi-variante.json
```

El primer comando levanta Vite en un puerto libre, inyecta el preset en `localStorage` y descarga el PDF mediante el mismo endpoint que usa la interfaz.

## Configuración Opcional

| Variable | Uso |
| --- | --- |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Ruta a un Chromium compatible. |
| `PDF_RENDER_ORIGIN` | Origen controlado para renderizar el PDF. |
| `PDFTOTEXT_PATH` | Ruta de `pdftotext`. |
| `PDFINFO_PATH` | Ruta de `pdfinfo`. |
| `PDFFONTS_PATH` | Ruta de `pdffonts`. |

## Convenciones

- Mantener TypeScript estricto y los modelos centralizados.
- Usar texto HTML real para contenido del CV.
- No representar texto mediante canvas, SVG, pseudo-elementos o imágenes.
- Mantener enlaces como elementos `<a>` para preservar anotaciones PDF.
- No modificar `presets.local/` con datos ficticios de prueba; las fixtures públicas pertenecen a `examples/`.
