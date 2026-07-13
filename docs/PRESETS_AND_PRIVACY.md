# Presets Y Privacidad

## Objetivo

Cada postulación puede tener una versión distinta sin duplicar componentes ni publicar información personal. Los datos reales se almacenan en `presets.local/` y en el `localStorage` del navegador.

## Protección En Git

`.gitignore` aplica estas reglas:

```gitignore
!presets.local/
presets.local/*
!presets.local/.gitkeep
```

Solo `.gitkeep` es versionable. Verifica un archivo antes de preparar el commit:

```powershell
git check-ignore -v presets.local\mi-postulacion.json
```

Nunca uses `git add -f` para incorporar un preset real.

## Formato

```json
{
  "version": 1,
  "id": "analista-funcional-jr",
  "label": "Analista Funcional Jr",
  "default": false,
  "data": {
    "layout": "compact",
    "personalInfo": {},
    "summary": "",
    "experience": [],
    "education": [],
    "courses": [],
    "projects": [],
    "skills": [],
    "languages": []
  },
  "ats": {
    "requiredTerms": ["Término obligatorio"],
    "forbiddenTerms": ["Afirmación no permitida"]
  }
}
```

Consulta [`../examples/preset.example.json`](../examples/preset.example.json) para ver un ejemplo completo con datos ficticios.

`default: true` indica qué variante se carga en el primer inicio cuando no existe un CV actual guardado. Si hay varios defaults, se utiliza el primero por nombre de archivo.

## Crear Una Variante

1. Abre una versión existente o la plantilla base.
2. Ajusta perfil, competencias, proyectos y orden para la postulación.
3. Pulsa **Guardar actual** y asigna un nombre descriptivo.
4. Pulsa **Exportar** para descargar el wrapper JSON.
5. Coloca el archivo dentro de `presets.local/` para que Vite lo descubra en futuros inicios.

Ejemplos de nombres:

```text
presets.local/desarrollador-dotnet.json
presets.local/analista-funcional-jr.json
presets.local/soporte-aplicaciones.json
```

La opción **Importar** acepta uno o varios wrappers y los agrega a la biblioteca del navegador. **Cargar** siempre solicita confirmación antes de reemplazar el CV actual. **Quitar** elimina una copia guardada en el navegador; un preset proveniente de `presets.local/` se retira borrando su archivo JSON.

## Dos Capas Locales

| Capa | Ventaja | Riesgo |
| --- | --- | --- |
| `localStorage` | Guardado automático e inmediato. | Puede borrarse al limpiar datos del navegador. |
| `presets.local/*.json` | Backup explícito y reutilizable. | Debe mantenerse fuera de Git. |

Usa los JSON como fuente durable. La biblioteca del navegador es una comodidad operativa. Cuando ambas capas contienen el mismo `id`, la versión guardada en el navegador tiene prioridad; al quitarla vuelve a mostrarse la versión del archivo.

## Carga Segura

`scripts/localPresetsPlugin.ts`:

- solo admite `GET`;
- rechaza conexiones que no provengan de loopback;
- limita cada archivo a 8 MiB;
- ignora JSON inválidos;
- responde con `Cache-Control: no-store`.

El frontend vuelve a sanitizar cada preset. Ningún archivo privado se importa desde TypeScript ni se copia al build.

## Reglas ATS Por Variante

`ats.requiredTerms` y `ats.forbiddenTerms` permiten que cada postulación tenga su propia auditoría sin publicar los términos reales:

```powershell
npm run analyze:ats -- artifacts/mi-cv.pdf presets.local/mi-postulacion.json
```

El analizador también comprueba automáticamente nombre, título, proyectos, estudios y experiencia visibles.
