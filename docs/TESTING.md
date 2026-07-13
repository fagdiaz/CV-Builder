# Pruebas

## Verificación Estática

```powershell
npm run lint
npm run build
```

El build ejecuta TypeScript antes de Vite. Cualquier error de contrato, import o plugin bloquea la salida.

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
```

La ausencia de Poppler debe fallar la prueba. No se admite marcar el PDF como ATS solo por su apariencia.

## Auditoría De Una Variante Privada

```powershell
npm run export:preset -- presets.local/mi-variante.json artifacts/mi-cv.pdf
npm run analyze:ats -- artifacts/mi-cv.pdf presets.local/mi-variante.json
```

Los términos privados permanecen en el JSON ignorado y no se incorporan a la fixture pública.
