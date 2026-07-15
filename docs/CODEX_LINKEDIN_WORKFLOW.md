# Flujo De LinkedIn Con Codex

Esta guía define pedidos reutilizables para revisar workspaces privados sin convertir Codex en una automatización de LinkedIn. Trabaja siempre sobre archivos ignorados por Git y revisa el diff antes de aceptar cambios.

## Reglas Para Cada Revisión

- Usa como fuente el CV o workspace local indicado; no busques el perfil en Internet.
- Modifica solo `draft`, salvo una instrucción explícita y confirmada sobre `current`.
- No agregues tecnologías, roles, fechas, resultados o niveles sin evidencia.
- No conviertas experiencia no técnica en experiencia de desarrollo.
- Conserva los IDs estables y la versión del esquema.
- Ejecuta sanitización, pruebas y revisión de privacidad después del cambio.
- No interactúes con LinkedIn: entrega propuestas o exports para aplicación manual.
- No prepares para Git ningún JSON de `presets.local/` o `linkedin.local/`.

## Prompts Reutilizables

```text
Revisá este CV local y proponé cambios para el workspace LinkedIn indicado.
Actualizá únicamente draft. No modifiques current ni el preset fuente.
No agregues una tecnología, rol o logro sin evidencia.
Mostrá primero las diferencias estructuradas y luego aplicá los cambios aprobados.
```

```text
Compará el CV seleccionado con el borrador de LinkedIn. Señalá contradicciones,
faltantes y diferencias intencionales sin usar un porcentaje de compatibilidad.
No cambies archivos todavía.
```

```text
Usá estos documentos de proyecto como evidencia. Registrá solo metadatos y una
síntesis necesaria; no copies secretos ni contenido privado completo al workspace.
```

```text
Generá un LinkedIn Pack en Markdown y JSON desde este workspace local. No abras,
consultes ni interactúes con LinkedIn. Verificá que ambos archivos estén ignorados.
```

## Control Posterior

1. Revisa `git diff` para confirmar que no se modificó `current` por accidente.
2. Ejecuta `npm run test:linkedin`, `npm run lint` y `npm run build`.
3. Confirma con `git check-ignore` que el workspace privado sigue excluido.
4. Revisa manualmente titular, fechas, educación, proyectos y aptitudes.
5. Exporta backup y aplica cada paso personalmente desde el asistente.
