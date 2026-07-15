# Checklist De Entrega

## Privacidad

- [ ] `git status --short` no muestra ningún JSON de `presets.local/`.
- [ ] `git status --short` no muestra ningún JSON de `linkedin.local/`.
- [ ] `git status --short` no muestra ningún JSON de `opportunities.local/`.
- [ ] `git check-ignore -v presets.local\archivo.json` confirma la regla esperada.
- [ ] `git check-ignore -v linkedin.local\archivo.json` confirma la regla esperada.
- [ ] `git check-ignore -v opportunities.local\archivo.json` confirma la regla esperada.
- [ ] No hay nombres, correos, teléfonos, direcciones ni perfiles reales en fuentes, tests o docs.
- [ ] `dist/` y `artifacts/` no están preparados para commit.
- [ ] No se utilizó `git add -f` sobre archivos privados.

## Calidad

- [ ] `npm ci` finaliza correctamente desde un entorno limpio.
- [ ] `npm run lint` pasa.
- [ ] `npm run build` pasa.
- [ ] `npm run test:linkedin` pasa.
- [ ] `npm run test:opportunities` pasa.
- [ ] `npm run test:pdf` pasa con Poppler disponible.
- [ ] `git diff --check` no informa errores.

## Producto

- [ ] La aplicación abre la variante default solo si no hay un CV actual guardado.
- [ ] Es posible guardar, importar, seleccionar, cargar, exportar y quitar variantes del navegador.
- [ ] La plantilla pública no contiene información real.
- [ ] La vista responsive conserva editor y previsualización utilizables.
- [ ] El número de hojas del preview coincide con el PDF exportado.
- [ ] La barra de visualización no se superpone al header al desplazar ambas columnas.
- [ ] La impresión A4 mantiene márgenes, divisores y enlaces.

## Asistente LinkedIn

- [ ] Snapshot y borrador permanecen independientes.
- [ ] Las secciones del snapshot distinguen vacío, provisional y verificado manualmente.
- [ ] Copiar registra `lastCopiedAt`, pero no marca el paso como aplicado.
- [ ] Importaciones corruptas o con conflictos no producen cambios parciales.
- [ ] Cambiar de workspace, ocultar o cerrar intenta guardar el progreso pendiente.
- [ ] Un error de cuota conserva la edición en memoria y el valor persistido anterior.
- [ ] El diff, la auditoría, el wizard y los modales funcionan con teclado y en mobile.
- [ ] Los backups completo y compacto se generan desde una fixture ficticia y actualizan `lastBackupAt` solo tras descargar.
- [ ] Los endpoints privados rechazan origen/host/remoto inválidos, symlinks, exceso de archivos y exceso de tamaño.
- [ ] No existen scraping, login, cookies, automatización DOM ni llamadas a LinkedIn.
- [ ] La única navegación externa es una apertura simple de la URL validada con `noopener` y `noreferrer`.

## PDF ATS

- [ ] El texto es seleccionable y aparece en `pdftotext`.
- [ ] Nombre, título, secciones, proyectos, estudios y experiencia se extraen.
- [ ] No aparecen caracteres corruptos ni palabras fragmentadas.
- [ ] Las fuentes están embebidas con codificación Unicode.
- [ ] `pdfinfo` informa A4, PDF etiquetado y no cifrado.
- [ ] `pdfinfo -url` incluye los enlaces visibles esperados.
- [ ] El analizador pasa con las reglas del preset privado objetivo.

## Radar De Oportunidades

- [ ] Captura individual, lote y archivos muestran preview antes de guardar.
- [ ] Fecha desconocida requiere revisión y una fecha antigua no se oculta.
- [ ] Los duplicados se explican y nunca se fusionan automáticamente.
- [ ] Cada coincidencia con el CV muestra evidencia; el CV base no cambia.
- [ ] Solo los cambios aceptados o editados aparecen en la variante y el PDF.
- [ ] Abrir o copiar no marca la oportunidad como aplicada.
- [ ] **Aplicada y siguiente** confirma, registra fecha e historial y avanza sin enviar nada.
- [ ] Importaciones con conflicto requieren reemplazar, copiar, fusionar, omitir o cancelar.
- [ ] Presets de CV, workspaces LinkedIn y JSON inválido/desconocido se identifican sin importación silenciosa.
- [ ] Backup, recuperación, mobile y generación PDF fueron verificados.
- [ ] No existen scraping, cookies, automatización de LinkedIn, IA ni envío automático.

## Git

- [ ] Se revisó el diff completo.
- [ ] El mensaje de commit describe el cambio sin datos personales.
- [ ] Solo se prepararon archivos intencionales.
- [ ] La rama y el remoto de destino son correctos antes del push.
