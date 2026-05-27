# Arquitectura del Proyecto

## Estructura de Carpetas

La distribución física del código fuente se organiza de la siguiente manera:

```
F:\React\cv-builder\src\
├── assets/                    # Recursos estáticos locales
├── components/                # Componentes modulares
│   ├── editor/                # Formularios interactivos del panel de edición
│   │   ├── EducationForm.tsx
│   │   ├── ExperienceForm.tsx
│   │   ├── PersonalForm.tsx
│   │   ├── ProjectsForm.tsx
│   │   └── SkillsLanguagesForm.tsx
│   ├── resume/                # Motor de previsualización y exportación A4
│   │   └── ResumePreview.tsx  <-- [Componente Crítico del Layout]
│   └── ui/                    # Primitivos UI genéricos
│       ├── Button.tsx
│       ├── Input.tsx
│       ├── SectionTitle.tsx
│       └── Textarea.tsx
├── data/                      # Datos iniciales estáticos del perfil
│   └── initialData.ts
├── types/                     # Tipados estrictos del modelo del CV
│   └── resume.ts
├── App.css                    # Estilos complementarios de la UI
├── App.tsx                    # Componente raíz. Maneja el estado y actua como controlador principal
├── index.css                  # Directivas Tailwind v4 y reglas de impresión físicas
└── main.tsx                   # Punto de entrada de React en el DOM
```

---

## Componentes y Flujos Principales

### 1. [`App.tsx`](file:///F:/React/cv-builder/src/App.tsx) (Controlador Central de Estado)
*   **Rol**: Declara el estado reactivo centralizado `cvData` que conforma todo el CV.
*   **Persistencia**: Sincroniza a través de un `useEffect` todos los cambios en `localStorage` con la clave `cv_builder_mvp_data`.
*   **Sanitización**: Contiene la función pura `sanitizeAndValidateCVData` que intercepta e inicializa de forma segura cualquier estructura de datos importada mediante JSON.
*   **Impresión**: Integra el hook `useReactToPrint` y lo vincula al elemento del preview.

### 2. [`ResumePreview.tsx`](file:///F:/React/cv-builder/src/components/resume/ResumePreview.tsx) (Motor de Visualización y Maquetación)
*   **Ref forwarded**: Exporta el componente a través de `React.forwardRef` para que `react-to-print` pueda obtener la referencia del contenedor de páginas final.
*   **Visual Scale Engine**: Implementa un zoom mediante escala CSS (`transform: scale`) para representar las hojas físicas A4 en pantalla de forma fluida y responsiva sin alterar las medidas en milímetros declaradas en CSS.
*   **Multi-Page Manager**: Mide en tiempo real la altura (`scrollHeight`) del contenido principal sin escalar. Si este excede el límite de `986px` (los `261mm` útiles de una hoja A4), incrementa automáticamente el estado `pageCount` y genera en bucle múltiples contenedores A4, aplicando una traslación CSS vertical proporcional `translateY(p * -986.4px)` para distribuir el contenido de manera secuencial y limpia sin duplicar la lógica de maquetación.
*   **Separator Hardening**: Utiliza una estructura semántica pura en CSS sin JavaScript (margen negativo y `overflow-hidden` en el contenedor padre, con margen y padding positivo en los hijos, y bullets posicionados absolutamente). Cuando un elemento de contacto realiza un wrap flexbox a la segunda línea, su viñeta `•` previa cae en la zona de margen negativo y se oculta automáticamente, garantizando que ninguna línea inicie o finalice con un separador gris.
*   **Filtros de Ocultado (Hide/Show)**: Filtra los datos reactivos del CV (`visibleExperience`, `visibleEducation`, etc.) antes de renderizar las páginas del preview, asegurando que los elementos con `hidden === true` no consuman espacio en la maquetación ni en el cálculo de hojas A4.
