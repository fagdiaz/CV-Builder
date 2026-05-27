# Registro de Versiones (Changelog)

---

## [v1.2.0] — 2026-05-26 (Versión Final Auditada)
### Añadido
*   **Visualizador Multipágina Real A4**: Cálculo del `scrollHeight` unscaled y paginación en bucle con traslación vertical `translateY(p * -986.4px)` para distribuir el contenido de forma continua en pantalla e impresora.
*   **Sistema de Ocultar/Mostrar (Hide/Show)**: Integración de la propiedad `hidden?: boolean` en interfaces de TypeScript y filtrado temprano en el preview. Adición de botones contextuales con opacidad y etiquetas ámbar `(Oculto en PDF)` en el editor.
*   **Separadores de Contacto por CSS Puro**: Composición semántica prefijada (`• dato`) y enmascaramiento por margen negativo y `overflow-hidden` para ocultar las viñetas en saltos de línea de flexbox de forma 100% estable sin costo de JS.

### Eliminado
*   Código JS obsoleto (`useLayoutEffect`, escuchadores de resize y temporizadores) del control de viñetas de contacto.
*   Documentación redundante (`docs/audit/README.md`).

---

## [v1.1.0] — 2026-05-26 (Hardening & Estabilización)
### Añadido
*   **Migración a Tailwind CSS v4**: Integración nativa a través de `@tailwindcss/vite`, actualización de directivas y configuración del tema tipográfico Inter.
*   **Sanitización Estricta de Datos**: Hardening de la entrada de archivos JSON y lectura de `localStorage` para prevenir inyecciones de código y desbordamientos de strings.
*   **Modularización de Contactos**: Construcción dinámica de la barra de datos de contacto filtrada por elementos activos.

---

## [v1.0.0] — 2026-05-25 (MVP Base)
### Añadido
*   Estructura modular de formularios de edición lateral y previsualización física A4.
*   Mecanismo básico de guardado automático en `localStorage`.
*   Integración básica con el hook de `react-to-print` para exportar el currículum.
