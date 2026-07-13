# Checklist De Entrega

## Privacidad

- [ ] `git status --short` no muestra ningún JSON de `presets.local/`.
- [ ] `git check-ignore -v presets.local\archivo.json` confirma la regla esperada.
- [ ] No hay nombres, correos, teléfonos, direcciones ni perfiles reales en fuentes, tests o docs.
- [ ] `dist/` y `artifacts/` no están preparados para commit.
- [ ] No se utilizó `git add -f` sobre archivos privados.

## Calidad

- [ ] `npm ci` finaliza correctamente desde un entorno limpio.
- [ ] `npm run lint` pasa.
- [ ] `npm run build` pasa.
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

## PDF ATS

- [ ] El texto es seleccionable y aparece en `pdftotext`.
- [ ] Nombre, título, secciones, proyectos, estudios y experiencia se extraen.
- [ ] No aparecen caracteres corruptos ni palabras fragmentadas.
- [ ] Las fuentes están embebidas con codificación Unicode.
- [ ] `pdfinfo` informa A4, PDF etiquetado y no cifrado.
- [ ] `pdfinfo -url` incluye los enlaces visibles esperados.
- [ ] El analizador pasa con las reglas del preset privado objetivo.

## Git

- [ ] Se revisó el diff completo.
- [ ] El mensaje de commit describe el cambio sin datos personales.
- [ ] Solo se prepararon archivos intencionales.
- [ ] La rama y el remoto de destino son correctos antes del push.
