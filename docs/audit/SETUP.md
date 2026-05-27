# Guía de Instalación y Ejecución

## Requisitos de Entorno
*   **Node.js**: Versión `>=20.0.0` requerida (especificado en `.nvmrc`).
*   **npm**: Versión `>=10.0.0` requerida (especificado en `package.json`).
*   **Sistema Operativo**: Compatible con Windows (PowerShell/CMD), macOS y Linux.

---

## Comandos de Inicialización

### 1. Instalación de Dependencias
Descarga e instala localmente las bibliotecas requeridas (React, Tailwind CSS v4, react-to-print):
```bash
npm install
```

### 2. Servidor de Desarrollo
Inicia el entorno de desarrollo local con HMR (Hot Module Replacement) activo:
```bash
npm run dev
```
*   **Acceso local**: Por defecto abrirá la dirección `http://localhost:5173/` en tu navegador.

### 3. Compilación de Producción
Compila el proyecto en activos optimizados y estáticos dentro de la carpeta `dist/`:
```bash
npm run build
```
*   **Archivos generados**: Genera un archivo `index.html` optimizado, un bundle Javascript de aproximadamente `189 kB` y un archivo CSS estilizado de `23 kB`.

### 4. Servidor de Previsualización Local
Levanta un servidor estático local para verificar el comportamiento exacto de los archivos compilados en producción:
```bash
npm run preview
```
