# Pruebas

## Verificación Estática

```powershell
npm run lint
npm run build
npm run test:linkedin
npm run test:opportunities
```

El build ejecuta TypeScript antes de Vite. Cualquier error de contrato, import o plugin bloquea la salida.

## Prueba Del Asistente LinkedIn

```powershell
npm run test:linkedin
```

La prueba usa [`../examples/linkedin-workspace.example.json`](../examples/linkedin-workspace.example.json), con identidad y organizaciones ficticias. Comprueba esquema, migración, límites, IDs duplicados, contaminación de prototipos, matriz de URLs, adaptador de CV sin invención, diff estructurado, sincronización parcial, retención de historial, clipboard, descargas y cuota mediante mocks.

También crea directorios adversariales para probar rutas reales, symlinks, extensiones, límites y orden determinista. El recorrido con Playwright crea, verifica, edita, persiste, recarga, exporta, importa y elimina un workspace; comprueba importación transaccional y conflictos, modo compacto, reanudación, cancelación, backups y errores de cuota. Confirma que copiar no implica aplicar, intercepta `window.open` y no visita LinkedIn. Además verifica que el editor de CV y el endpoint PDF sigan disponibles.

## Prueba Del Radar De Oportunidades

```powershell
npm run test:opportunities
```

Usa [`../examples/opportunity-workspace.example.json`](../examples/opportunity-workspace.example.json), sin datos reales. Comprueba esquema y migración, Unicode, límites, contaminación de prototipos, URLs, fechas relativas, captura múltiple, TXT, Markdown, JSON, CSV, EML sin adjuntos, extracción sin invención, duplicados, evidencia, prioridad, adaptación inmutable del CV, mensajes, backups, recuperación y cuota.

El recorrido Playwright parte de un navegador limpio y usa la interfaz para importar y cargar el preset público, crear un workspace, capturar publicaciones .NET, funcional, ambigua, antigua, URL sola y duplicada, confirmar campos, comparar, resolver el diff, guardar una variante y descargar el PDF. El PDF descargado se inspecciona con `pdftotext` y `pdfinfo` para confirmar que contiene el título adaptado, no el título base y ocupa una página.

También verifica feedback y recuperación ante exportación fallida, clipboard, popup, cuota, storage corrupto y error de render controlado; imports de preset CV, workspace LinkedIn y JSON inválido/desconocido; ausencia de CV; backup/restauración; persistencia; **Aplicada y siguiente**; ausencia de errores inesperados de consola o red; y layout sin overflow en 1440, 1024, 700 y 390 px. Las navegaciones externas se interceptan y no visitan LinkedIn.

## Prueba PDF Integral

```powershell
npm run test:pdf
```

La prueba usa [`../examples/preset.example.json`](../examples/preset.example.json), nunca datos privados. Valida:

- servidor Vite sobre IPv6 loopback;
- endpoint local de presets y cabeceras sin caché;
- importación, selección y confirmación de carga;
- una sola página en preview cuando el mismo contenido exporta una sola página;
- scroll independiente de editor y preview, sin solapar la barra principal;
- ausencia de controles JSON duplicados en el header;
- endpoint PDF y descarga desde la interfaz;
- firma `%PDF`, nombre de archivo y tamaño mínimo;
- texto Unicode recuperado por `pdftotext`;
- cadenas requeridas y prohibidas;
- una página A4, etiquetada y sin cifrar;
- orden de secciones y encabezados unidos a su contenido;
- Arial normal y bold embebidas con mapeo Unicode;
- anotaciones para correo, WhatsApp, perfiles y proyectos;
- ejecución del analizador ATS genérico.

## Dependencias Poppler

Las pruebas requieren `pdftotext`, `pdfinfo` y `pdffonts`. En Windows pueden instalarse con:

```powershell
winget install --id oschwartz10612.Poppler --exact
```

Si no están en `PATH`, configura rutas explícitas:

```powershell
$env:PDFTOTEXT_PATH = 'C:\ruta\a\pdftotext.exe'
$env:PDFINFO_PATH = 'C:\ruta\a\pdfinfo.exe'
$env:PDFFONTS_PATH = 'C:\ruta\a\pdffonts.exe'
npm run test:pdf
npm run test:opportunities
```

La ausencia de Poppler debe fallar la prueba. No se admite marcar el PDF como ATS solo por su apariencia.

## Auditoría De Una Variante Privada

```powershell
npm run export:preset -- presets.local/mi-variante.json artifacts/mi-cv.pdf
npm run analyze:ats -- artifacts/mi-cv.pdf presets.local/mi-variante.json
```

Los términos privados permanecen en el JSON ignorado y no se incorporan a la fixture pública.
