# Creador de CV Profesional (A4 ATS-Friendly)

Este proyecto es un editor web minimalista y responsivo diseñado para redactar, previsualizar en tiempo real y exportar currículums (CV) con calidad editorial absoluta. Cumple con los estándares de lectura de los sistemas **ATS (Applicant Tracking Systems)** y garantiza una fidelidad de píxel perfecto en formato físico **A4**.

El objetivo principal de este MVP es lograr una **fidelidad absoluta entre pantalla e impresora (Print-Preview Fidelity)** de forma ágil, liviana y sin costo de procesamiento.

---

## 🛠️ Stack Tecnológico
*   **React 18**: Ciclo de vida reactivo eficiente.
*   **TypeScript**: Tipado estricto de datos del currículum.
*   **Tailwind CSS v4**: Maquetación precisa nativa mediante compilador Vite.
*   **Vite**: Entorno de desarrollo rápido y empaquetado optimizado en milisegundos.
*   **react-to-print**: Exportación directa y fiel a PDF desde el motor del navegador.

---

## 🚀 Guía de Inicio Rápido

### Requisitos
*   **Node.js**: Versión `>=20.0.0`
*   **npm**: Versión `>=10.0.0`

### Comandos Principales
1.  **Instalar dependencias**:
    ```bash
    npm install
    ```
2.  **Servidor de desarrollo local**:
    ```bash
    npm run dev
    ```
3.  **Compilar para producción**:
    ```bash
    npm run build
    ```
4.  **Previsualizar compilación local**:
    ```bash
    npm run preview
    ```

---

## 📂 Documentación Técnica Extendida

Toda la especificación de ingeniería, auditoría de estabilidad e historial de cambios se encuentra en la carpeta [`docs/audit/`](file:///F:/React/cv-builder/docs/audit):

1.  **[Arquitectura (`ARCHITECTURE.md`)](file:///F:/React/cv-builder/docs/audit/ARCHITECTURE.md)**: Estructura de carpetas, flujo de estado reactivo y explicaciones detalladas del motor multipágina y el enmascaramiento de viñetas.
2.  **[Criterios del Stack (`STACK.md`)](file:///F:/React/cv-builder/docs/audit/STACK.md)**: Justificación técnica y ventajas de las herramientas elegidas.
3.  **[Guía de Configuración (`SETUP.md`)](file:///F:/React/cv-builder/docs/audit/SETUP.md)**: Manual detallado de requisitos e instalación.
4.  **[Registro de Cambios (`CHANGES.md`)](file:///F:/React/cv-builder/docs/audit/CHANGES.md)**: Hardening de seguridad, migración CSS v4 y fixes del MVP.
5.  **[Historial de Versiones (`VERSIONS.md`)](file:///F:/React/cv-builder/docs/audit/VERSIONS.md)**: Changelog formal desde el MVP base hasta la v1.2.0 final auditada.
