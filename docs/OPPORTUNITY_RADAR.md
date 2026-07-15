# Radar De Oportunidades

## Alcance

**Oportunidades** registra publicaciones encontradas manualmente, estructura sus datos, clasifica recencia, explica duplicados y prioridad, compara requisitos con evidencia del CV y prepara una postulación editable. No es un scraper, bot, CRM ni servicio de inteligencia artificial.

El usuario siempre realiza la búsqueda externa, copia el contenido, revisa los borradores, abre el canal de postulación y pulsa **Enviar** personalmente. Copiar o abrir una URL no cambia el estado a `applied`.

## Fuentes Y Captura

La acción **Agregar publicaciones** acepta una publicación o un lote separado por `---`. Solo lee el portapapeles tras pulsar el botón correspondiente. También admite:

- TXT y Markdown como bloques de texto;
- JSON con una lista de capturas;
- CSV con columna `texto` o `text`;
- EML de texto plano, sin adjuntos ni contenido Base64.

Cada archivo se limita a 1 MB y el lote a 100 bloques. El contenido se renderiza como texto React. Una URL HTTPS puede conservarse sin texto, pero queda pendiente porque el Radar no descarga ni inspecciona la publicación.

## Búsquedas Preparadas

Los perfiles iniciales cubren .NET trainee/junior y análisis funcional/sistemas en español e inglés. **Copiar y abrir** copia la consulta y abre la URL configurada; el usuario selecciona manualmente las vistas y filtros de LinkedIn. El Radar no inspecciona esa pestaña.

## Fechas Y Recencia

El parser reconoce ISO, fecha local, hoy, ayer, horas y días en español o inglés. Conserva el valor original, fecha inferida, confianza y fecha de captura. La clasificación es:

- `recent`: entre 0 y 7 días;
- `old`: más de 7 días;
- `unknown`: no existe una fecha suficientemente clara.

La fecha de captura nunca reemplaza una fecha de publicación desconocida.

## Extracción Y Taxonomía

La extracción usa reglas y expresiones regulares prudentes. Conserva el texto original y registra por campo valor, confianza, fragmento de evidencia y confirmación manual. La taxonomía versionada separa nombres visibles de alias de tecnologías y conceptos.

Un término deseable no se convierte en obligatorio. La presencia de una tecnología no demuestra dominio, una mención de inglés no infiere nivel y modalidad híbrida no se presenta como remota.

## Duplicados Y Prioridad

Los duplicados se proponen por URL normalizada, huella de texto, cargo/empresa, contacto y similitud de términos. La interfaz muestra el motivo y exige elegir conservar, fusionar o descartar; nunca fusiona sola.

La prioridad suma pesos visibles por recencia, contacto, tipo de publicación, familia de rol, seniority y evidencia. También resta por fecha antigua/desconocida y brechas. El puntaje ordena trabajo, no representa una probabilidad ni oculta descartes.

## Comparación Y CV Adaptado

El usuario puede comparar con el CV actual o una variante local. Cada requisito se clasifica como respaldado, parcial, introductorio, no respaldado, desconocido o no aplicable y muestra el fragmento del CV que justifica la decisión.

**Preparar CV** crea una copia del CV elegido. Puede alinear el título objetivo y reordenar competencias, proyectos y experiencia ya existentes. No modifica empresas, fechas, formación, idioma ni contenido de origen. El diff explica campo, motivo, requisito y evidencia. Solo los cambios aceptados o editados se aplican a la variante; guardar y exportar permanecen bloqueados mientras haya propuestas pendientes.

## Application Pack Y Tracker

El paquete incluye resumen, texto original, requisitos, coincidencias, brechas, borrador de CV, mensajes, correo, respuestas de formulario, argumentos de entrevista, URL, notas y checklist. Los textos son deterministas, editables y usan marcadores `[Confirmar ...]` cuando falta información.

Puede exportarse JSON, Markdown, texto, variante de CV y PDF ATS. El JSON no incorpora el PDF. El estado `applied` solo se asigna mediante **Marcar enviada** o **Aplicada y siguiente**, siempre con confirmación, fecha e historial. La segunda opción avanza a la próxima oportunidad no terminal y tampoco envía información.

## Privacidad Y Backups

Las claves están centralizadas y versionadas:

```text
cv_builder_opportunity_workspaces_v1
cv_builder_active_opportunity_workspace_v1
cv_builder_opportunity_preferences_v1
```

`opportunities.local/` está ignorado por Git salvo `.gitkeep`. `/api/local-opportunity-workspaces` es GET, loopback, mismo origen, sin caché, sin CORS y sin escritura; reutiliza la validación de rutas reales y rechazo de symlinks. El navegador ofrece backup completo, compacto, restauración transaccional y recuperación aislada de datos corruptos.

La restauración distingue workspaces de Oportunidades, presets de CV, workspaces de LinkedIn, JSON desconocido y JSON inválido. Un preset de CV puede enviarse al Editor con confirmación; nunca se convierte silenciosamente en un workspace.

## Limitaciones

- No descarga contenido desde LinkedIn ni otros portales.
- No valida que una publicación externa siga disponible.
- No usa IA; la extracción puede requerir corrección manual.
- No envía mensajes, correos, formularios ni postulaciones.
- La persistencia del navegador no reemplaza un backup descargado.

## Flujo Recomendado

1. Cargar un CV en el Editor o elegir una variante local.
2. Crear o seleccionar un workspace y agregar publicaciones.
3. Confirmar fecha, cargo, empresa, requisitos y duplicados.
4. Revisar prioridad y evidencia contra el CV elegido.
5. Crear el Application Pack y revisar el diff.
6. Guardar la variante privada y generar el PDF ATS.
7. Editar y copiar el mensaje o correo.
8. Abrir la postulación, adjuntar y enviar manualmente.
9. Volver al Radar y marcarla como enviada.
