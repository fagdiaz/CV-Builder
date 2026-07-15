# Asistente De Actualización De LinkedIn

## Propósito Y Límites

El asistente prepara localmente los textos y el orden de una actualización de LinkedIn. Mantiene el contenido declarado como actual, una propuesta editable, diferencias, hallazgos de alineación y una lista de pasos. El usuario siempre pega, revisa y guarda personalmente los cambios en LinkedIn.

La aplicación no inicia sesión, almacena cookies o credenciales, lee LinkedIn, inspecciona pestañas, automatiza formularios, publica contenido ni llama a APIs de LinkedIn. Las únicas acciones externas son copiar texto y abrir una URL HTTPS configurada por el usuario en una pestaña independiente.

## Workspaces Y Fuente Del CV

Cada workspace versionado contiene un objetivo profesional, URL de perfil, snapshot `current`, borrador `draft`, pasos, historial, evidencia, hallazgos ignorados y configuración editorial. Puede crearse desde el CV actual o desde una variante seleccionada. El adaptador copia solo hechos presentes en `CVData`; no agrega tecnologías, eleva niveles ni transforma una función no técnica en experiencia de desarrollo.

Antes de crear o regenerar se muestra un resumen y se exige confirmación. La regeneración modifica únicamente el borrador. Snapshot, CV y preset fuente permanecen independientes.

Los workspaces se pueden seleccionar, renombrar, duplicar, exportar, importar y eliminar. La duplicación sirve para cambiar narrativa, orden y énfasis según el objetivo; la auditoría ayuda a detectar si se alteraron hechos.

## Snapshot, Borrador Y Diferencias

`current` significa “contenido que el usuario declara como publicado”; nunca implica lectura automática de LinkedIn. Al crear puede comenzar vacío o como copia provisional del borrador. Cada sección queda como `empty`, `provisional` o `verified`; la verificación siempre es una acción manual y solo está disponible si hay contenido. `draft` es la propuesta que se revisará. Ambos son editables desde el selector Actual/Borrador.

El diff compara entidades por ID estable y luego sus campos. Distingue agregado, eliminado, modificado, reordenado e intencional; los textos largos muestran cambios por palabras. La auditoría CV/LinkedIn lista severidad, sección, valores y recomendación sin porcentajes ni puntuaciones ficticias. Un hallazgo puede ignorarse solo con un motivo y luego restaurarse.

## Secciones

El editor incluye titular y variantes deterministas, Acerca de principal y breve, experiencia, formación, proyectos, aptitudes, destacados y borradores de publicaciones. Los contadores son ayudas configurables, no límites oficiales atribuidos a LinkedIn. Evidencia manual, TXT, Markdown o JSON puede asociarse por ID sin leer arbitrariamente el disco.

## Actualización Guiada

El modo **Actualizar LinkedIn** ordena los cambios en pasos con estados `pending`, `ready`, `copied`, `applied` y `skipped`. Muestra actual, propuesta y diff, permite notas, filtros, navegación y progreso. El modo compacto conserva el paso y filtro activos para reanudar la sesión sin ocultar la comparación ni las acciones explícitas.

**Copiar y abrir LinkedIn** valida el texto, usa el portapapeles con fallback local y abre la URL configurada con `noopener` y `noreferrer`. Si el popup se bloquea, el texto permanece copiado y se informa cómo abrir el perfil por separado. Copiar nunca marca como aplicado; esa decisión siempre exige una acción manual.

Al terminar, **Tomar el borrador aplicado como estado actual** muestra una confirmación y reemplaza solo secciones o entidades aplicadas. Conserva elementos omitidos o pendientes y registra historial.

## Persistencia, Backups Y Privacidad

El navegador guarda con debounce en claves `cv_builder_linkedin_*_v1` y fuerza un flush antes de cambiar de workspace, al ocultar la página y antes de cerrar cuando es posible. Si se agota la cuota, conserva el estado en memoria, no reemplaza el valor anterior y muestra un error persistente. `localStorage` puede perderse al limpiar datos, cambiar de navegador o usar modo privado, por lo que no debe ser el único backup.

Las descargas disponibles son workspace JSON, backup completo o compacto de todos los workspaces, Markdown, texto y checklist. El workspace registra `lastBackupAt` solo cuando se inicia correctamente la descarga y recomienda otra copia si falta, es antigua o precede al progreso terminado. Para una copia durable, guarda el JSON descargado en `linkedin.local/`. Ese directorio está ignorado por Git excepto `.gitkeep`.

Vite descubre `linkedin.local/*.json` mediante `GET /api/local-linkedin-workspaces`, solo desde loopback y sin caché. El endpoint es de solo lectura. Esta decisión evita path traversal, escrituras arbitrarias y manejo de fallos atómicos; guardar consiste en descargar y mover manualmente el backup.

## Restauración Y Errores

Para restaurar, usa **Importar JSON** con uno o varios workspaces o un backup completo. Primero se valida el lote entero y luego se persiste de forma transaccional; un error no deja una importación parcial. Los conflictos de ID requieren elegir reemplazar, importar como copia, omitir o cancelar. Se validan versión, tamaño, URLs, cantidades e IDs únicos antes de persistir. Los archivos corruptos, versiones futuras, cuota agotada, URL inválida, clipboard o popup bloqueados muestran mensajes diferenciados sin stack traces.

Los datos importados se renderizan como texto React. No se interpreta HTML ni se aceptan URLs `javascript:`. La migración actual produce el esquema v2 y admite v1 y un formato preliminar v0; versiones futuras desconocidas se rechazan.

## Flujo Recomendado

1. Selecciona el CV fuente y crea el workspace después de revisar el resumen.
2. Completa la URL local del perfil y registra manualmente el snapshot actual.
3. Revisa el borrador, el diff y la auditoría de alineación.
4. Ajusta textos sin incorporar afirmaciones sin evidencia.
5. Recorre **Actualizar LinkedIn**, copia y abre el perfil.
6. Pega, revisa y guarda manualmente en LinkedIn.
7. Marca el paso como aplicado o omitido y continúa al próximo pendiente.
8. Sincroniza únicamente el borrador aplicado como snapshot actual.
9. Exporta un backup JSON al finalizar.

## Solución De Problemas

- **No aparecen archivos locales:** ejecuta Vite en localhost, confirma extensión `.json` y valida que el archivo esté dentro de `linkedin.local/`.
- **No se guarda:** revisa la cuota del navegador y descarga un backup antes de limpiar almacenamiento.
- **No abre el perfil:** configura una URL HTTPS de LinkedIn y habilita popups; usa **Abrir mi perfil** si la copia ya se completó.
- **No copia:** concede permiso al portapapeles. El fallback requiere que el documento tenga foco.
- **Importación rechazada:** usa el mensaje mostrado para corregir JSON, versión, URL o tamaño. La fixture pública sirve como referencia.

## CLI Postergada

Esta versión prioriza la interfaz y reutiliza los validadores directamente en el navegador y en Node Test. No se agregó una CLI porque cargar TypeScript de producción desde scripts ESM exigiría otra capa de ejecución o duplicar validación. Los exports de la interfaz cubren el flujo actual sin ampliar mantenimiento.
