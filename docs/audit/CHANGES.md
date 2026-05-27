# Bitácora de Cambios y Estabilización

## Resumen de Cambios Realizados

A lo largo del proceso de auditoría y estabilización del MVP, se implementaron mejoras quirúrgicas enfocadas exclusivamente en la fidelidad de impresión y la excelencia visual de la hoja de vida, manteniendo la arquitectura base libre de complejidad:

### 1. Migración y Estabilización a Tailwind CSS v4
*   **Acción**: Limpieza de las dependencias e integración del plugin oficial `@tailwindcss/vite`.
*   **Estilos**: Configuración de las fuentes y el tema dentro de las nuevas directivas de `@theme` en [`src/index.css`](file:///F:/React/cv-builder/src/index.css).
*   **Optimización**: El motor de Vite compila el bundle CSS final en un archivo estático super liviano de `23.5 kB`.

### 2. Hardening y Robustez de Datos
*   **Acción**: Validación y sanitización estricta del flujo de entrada de datos en [`App.tsx`](file:///F:/React/cv-builder/src/App.tsx).
*   **Seguridad**: Bloqueo de inyecciones maliciosas o desbordamientos de strings provenientes del archivo JSON importado, asegurando que el estado React sea predecible y cumpla con el tipado TypeScript de `CVData`.

### 3. Solución Definitiva al Bug de Separadores de Contacto (Bullets)
*   **Problema anterior**: Los separadores de contacto quedaban huérfanos y colgando al final del renglón al haber saltos de línea (wrap), o aparecían al comienzo del siguiente renglón, o generaban parpadeos de recálculo (thrashing).
*   **Solución**: 
    *   Sustitución de las inserciones condicionales hardcodeadas por un mapeo dinámico basado en un array filtrado de datos activos (`activeContacts`).
    *   Diseño de un algoritmo estático en CSS en [`ResumePreview.tsx`](file:///F:/React/cv-builder/src/components/resume/ResumePreview.tsx) usando el truco de enmascaramiento por margen negativo y `overflow-hidden` en el contenedor padre, con margen y padding positivo en los hijos, y bullets absolutos prefijados.
    *   Cuando ocurre un salto de renglón natural de flexbox, el bullet del primer elemento de la segunda línea cae en la zona de margen negativo exterior y es recortado físicamente por el navegador, garantizando de forma 100% estable que **las líneas jamás comiencen ni terminen con viñetas**.

### 4. Motor Multipágina Real A4
*   **Problema anterior**: Los currículums extensos simplemente se recortaban al final de la primera hoja A4 en pantalla, destruyendo la fidelidad WYSIWYG de la hoja.
*   **Solución**:
    *   Detección reactiva de desbordamiento de contenido midiendo el `scrollHeight` del contenedor principal de datos frente al límite físico de `986px` (la altura útil imprimible de una página A4, excluyendo márgenes).
    *   Segmentación dinámica de páginas: Cuando el contenido excede el límite, se incrementa el estado `pageCount` y se generan múltiples contenedores físicos de página A4 consecutivas.
    *   Aplicación de traslaciones CSS `translateY` en bucle para desplazar proporcionalmente el contenido a lo largo de las páginas subsiguientes sin repetir el encabezado y manteniendo la integridad del flujo del documento.
    *   Implementación de saltos de página nativos en impresora (`break-after: page;`) y una interfaz de previsualización en pantalla con separadores visuales sobrios al estilo de suites ofimáticas (Google Docs, Word).
