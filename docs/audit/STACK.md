# Stack Tecnológico

## Tecnologías Principales y Criterios de Selección

El stack de este MVP fue elegido por su estabilidad, velocidad de compilación y control del ciclo de renderizado:

### 1. React (v18.3)
*   **Rol**: Framework de la interfaz de usuario.
*   **Ventaja**: Modelo reactivo eficiente para sincronizar inmediatamente los formularios de entrada con el documento de previsualización.
*   **Razón**: Ecosistema maduro y óptima interacción con hooks de renderizado como `useRef` y `useLayoutEffect` necesarios para cálculos de maquetación.

### 2. TypeScript (v5.5)
*   **Rol**: Tipado estricto y seguridad en tiempo de compilación.
*   **Ventaja**: El esquema de currículum (`CVData`) está fuertemente tipado en [`src/types/resume.ts`](file:///F:/React/cv-builder/src/types/resume.ts). 
*   **Razón**: Garantiza la validez de los datos al importar o exportar esquemas JSON, evitando errores sintácticos o referencias indefinidas.

### 3. Vite (v5.4)
*   **Rol**: Bundler y entorno de desarrollo rápido.
*   **Ventaja**: Hot Module Replacement (HMR) instantáneo y compilación de producción optimizada en menos de un segundo (vía esbuild).
*   **Razón**: Elimina la sobrecarga de herramientas pesadas (como Webpack) para lograr un MVP ágil.

### 4. Tailwind CSS v4
*   **Rol**: Framework de estilos de última generación.
*   **Ventaja**: Integración nativa rápida con Vite mediante el compilador `@tailwindcss/vite`, reduciendo el tamaño final del archivo CSS de producción.
*   **Razón**: Facilita la creación de una maquetación rígida de alta precisión para el documento, utilizando unidades exactas (`mm`) y clases utilitarias limpias.

### 5. react-to-print (v3.3)
*   **Rol**: Puente directo con el motor de impresión del navegador.
*   **Ventaja**: Clona el árbol del DOM especificado por la referencia de React y gatilla la impresión directa con total fidelidad.
*   **Razón**: Suprime la necesidad de configurar soluciones complejas de generación de PDFs en el servidor (como Puppeteer o PDFKit), logrando exportaciones instantáneas y sin costo en el lado del cliente.
