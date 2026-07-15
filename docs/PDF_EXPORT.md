# Exportación PDF ATS

La vista del asistente LinkedIn no participa de la generación PDF. El modo de renderizado ATS fuerza la vista del CV y conserva el contrato documentado a continuación.

## Decisión Técnica

El PDF se genera con `page.pdf()` de Playwright/Chromium. Este flujo preserva texto seleccionable, fuentes embebidas y anotaciones de enlace. La impresión nativa sigue disponible, pero no es la ruta de validación ATS.

## Flujo

1. La interfaz envía `{ data, theme }` a `POST /api/export-pdf`.
2. El plugin inicia Chrome, Edge o el ejecutable configurado.
3. Una página aislada recibe los datos en `cv_builder_current_cv`.
4. React renderiza `/?ats-pdf=1` y se espera `data-pdf-ready="true"`.
5. Se espera `document.fonts.status === "loaded"` y la carga de imágenes.
6. Chromium genera A4 con fondo, etiquetado y tamaño CSS preferido.
7. El navegador descarga el `Buffer` PDF devuelto por el endpoint.

## Contrato

```http
POST /api/export-pdf
Content-Type: application/json

{
  "data": { "personalInfo": {}, "experience": [] },
  "theme": "graphite"
}
```

Respuesta exitosa:

```http
200 OK
Content-Type: application/pdf
Content-Disposition: attachment; filename="Nombre_Rol.pdf"
```

Los errores incluyen `phase` para distinguir solicitud, origen, navegador, navegación, render, fuentes, creación o limpieza.

## Reglas De Contenido

- Fuente Arial con alternativas Helvetica y sans-serif.
- Una sola columna semántica.
- Texto representado por nodos HTML reales.
- Separadores simples como pipes, comas o guiones.
- `printBackground: true` para conservar líneas y acentos editoriales.
- `tagged: true` y PDF no cifrado.
- Saltos controlados para evitar cortar caracteres o encabezados.

## Paridad De La Vista Previa

La vista A4 reserva 12 mm verticales y 15 mm horizontales, equivalentes al área útil de impresión. La cantidad de hojas se calcula con la altura real del viewport de contenido, no con una constante aproximada en píxeles.

La escala visual se ajusta inicialmente al ancho disponible y no modifica las dimensiones usadas para imprimir o exportar. El control **Ajustar** encaja la hoja completa por ancho y alto. Las páginas clonadas existen solo para la representación en pantalla y se excluyen durante la impresión.

## Enlaces

Chromium transforma los elementos `<a>` en anotaciones PDF. Se conservan `mailto:`, `tel:`, `https://wa.me/`, perfiles y repositorios. Si `personalInfo.whatsapp` existe, el texto del teléfono continúa visible pero su destino abre WhatsApp.

## Validación Manual

```powershell
pdftotext -layout -enc UTF-8 artifacts\mi-cv.pdf -
pdfinfo artifacts\mi-cv.pdf
pdffonts artifacts\mi-cv.pdf
pdfinfo -url artifacts\mi-cv.pdf
```

Una revisión visual no sustituye estas comprobaciones. Un PDF puede verse correcto y perder texto al extraerlo.
