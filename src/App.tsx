import { lazy, Suspense, useState, useEffect, useRef, type ChangeEvent } from 'react';
import { useReactToPrint } from 'react-to-print';
import type { AccentTheme, CVData } from './types/resume';
import { initialData } from './data/initialData';
import { buildPdfFilename, buildPdfTitle } from './utils/pdfNaming';
import {
  CURRENT_CV_STORAGE_KEY,
  LOCAL_PRESETS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  emptyData,
  parsePreset,
  parsePresetList,
  sanitizeCVData,
  slugifyPresetId,
  upsertPresets,
  type CVPreset,
} from './utils/cvData';

// UI components
import { Button } from './components/ui/Button';
import { LinkedInErrorBoundary } from './components/LinkedInErrorBoundary';
import { OpportunityErrorBoundary } from './components/OpportunityErrorBoundary';

// Editor Forms
import { PersonalForm } from './components/editor/PersonalForm';
import { ExperienceForm } from './components/editor/ExperienceForm';
import { EducationForm } from './components/editor/EducationForm';
import { ProjectsForm } from './components/editor/ProjectsForm';
import { SkillsLanguagesForm } from './components/editor/SkillsLanguagesForm';

// Resume Preview
import { ResumePreview } from './components/resume/ResumePreview';

const LinkedInWorkspaceView = lazy(() => import('./features/linkedin'));
const OpportunityWorkspaceView = lazy(() => import('./features/opportunities'));
const ACTIVE_VIEW_STORAGE_KEY = 'cv_builder_active_view';

function App() {
  const isAtsPdfMode = new URLSearchParams(window.location.search).has('ats-pdf');
  const [activeView, setActiveView] = useState<'cv' | 'linkedin' | 'opportunities'>(() => {
    const requestedView = new URLSearchParams(window.location.search).get('view') || localStorage.getItem(ACTIVE_VIEW_STORAGE_KEY);
    return (
    !isAtsPdfMode && (
      requestedView === 'linkedin' || requestedView === 'opportunities'
    )
      ? requestedView
      : 'cv'
    );
  });
  const hadStoredCurrentRef = useRef(Boolean(localStorage.getItem(CURRENT_CV_STORAGE_KEY)));
  const [cvData, setCvData] = useState<CVData>(() => {
    const saved = localStorage.getItem(CURRENT_CV_STORAGE_KEY);
    if (saved) {
      try {
        return sanitizeCVData(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading saved CV data, resetting.', e);
      }
    }
    return initialData;
  });

  const presetInputRef = useRef<HTMLInputElement>(null);
  const resumeRef = useRef<HTMLDivElement>(null);
  const [browserPresets, setBrowserPresets] = useState<CVPreset[]>(() => {
    try {
      return parsePresetList(JSON.parse(localStorage.getItem(LOCAL_PRESETS_STORAGE_KEY) ?? '[]'));
    } catch {
      return [];
    }
  });
  const [filePresets, setFilePresets] = useState<CVPreset[]>([]);
  const localPresets = upsertPresets(filePresets, browserPresets);
  const [selectedPresetId, setSelectedPresetId] = useState(() => localPresets[0]?.id ?? '');
  const [activeTheme, setActiveTheme] = useState<AccentTheme>(() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    return savedTheme === 'deepTeal' || savedTheme === 'navyInk' || savedTheme === 'mutedOlive'
      ? savedTheme
      : 'graphite';
  });
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfExportError, setPdfExportError] = useState('');

  // Auto-save to localStorage
  useEffect(() => {
    localStorage.setItem(CURRENT_CV_STORAGE_KEY, JSON.stringify(cvData));
  }, [cvData]);

  useEffect(() => {
    localStorage.setItem(LOCAL_PRESETS_STORAGE_KEY, JSON.stringify(browserPresets));
  }, [browserPresets]);

  useEffect(() => {
    if (isAtsPdfMode) return;
    let cancelled = false;

    const loadPrivatePresets = async () => {
      try {
        const response = await fetch('/api/local-presets', { cache: 'no-store' });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
        const payload = await response.json() as { presets?: unknown };
        const privatePresets = parsePresetList(payload.presets);
        if (cancelled || privatePresets.length === 0) return;

        setFilePresets(privatePresets);
        const defaultPreset = privatePresets.find((preset) => preset.default) ?? privatePresets[0];
        setSelectedPresetId(defaultPreset.id);
        if (!hadStoredCurrentRef.current) {
          setCvData(structuredClone(defaultPreset.data));
          hadStoredCurrentRef.current = true;
        }
      } catch (error) {
        console.info('No se encontraron versiones privadas servidas localmente.', error);
      }
    };

    void loadPrivatePresets();
    return () => {
      cancelled = true;
    };
  }, [isAtsPdfMode]);

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, activeTheme);
  }, [activeTheme]);

  useEffect(() => {
    if (!isAtsPdfMode) localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, activeView);
  }, [activeView, isAtsPdfMode]);

  useEffect(() => {
    if (!isAtsPdfMode) return;
    document.title = buildPdfTitle(cvData.personalInfo.name, cvData.personalInfo.title);
  }, [cvData.personalInfo.name, cvData.personalInfo.title, isAtsPdfMode]);

  // Printing handler using react-to-print hook
  const handlePrint = useReactToPrint({
    contentRef: resumeRef,
    documentTitle: cvData.personalInfo.name
      ? `CV_${cvData.personalInfo.name.replace(/\s+/g, '_')}`
      : 'CV_Profesional',
  });

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    setPdfExportError('');

    try {
      const response = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: cvData, theme: activeTheme }),
      });

      if (!response.ok) {
        const responseText = await response.text();
        let result: { error?: string; phase?: string } = {};
        try {
          result = JSON.parse(responseText) as { error?: string; phase?: string };
        } catch (parseError) {
          console.error('La respuesta de error del exportador no es JSON valido.', parseError);
        }
        const phase = result.phase ? `Fase ${result.phase}: ` : '';
        throw new Error(`${phase}${result.error ?? responseText ?? 'No se pudo generar el PDF ATS.'}`);
      }

      const contentType = response.headers.get('Content-Type') ?? '';
      if (!contentType.toLowerCase().includes('application/pdf')) {
        throw new Error('El servidor respondio correctamente, pero no devolvio un archivo PDF.');
      }

      const pdfBlob = await response.blob();
      const downloadUrl = URL.createObjectURL(pdfBlob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = downloadUrl;
      downloadAnchor.download = buildPdfFilename(
        cvData.personalInfo.name,
        cvData.personalInfo.title,
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      setPdfExportError(error instanceof Error ? error.message : 'No se pudo generar el PDF ATS.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const loadPreset = (preset: CVData, label: string) => {
    if (window.confirm(`¿Quieres cargar ${label}? Se sobrescribirá tu información actual.`)) {
      setCvData(structuredClone(preset));
    }
  };

  const handleImportPresets = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const imported: CVPreset[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      try {
        imported.push(parsePreset(JSON.parse(await file.text()), file.name.replace(/\.json$/i, '')));
      } catch {
        rejected.push(file.name);
      }
    }

    if (imported.length > 0) {
      setBrowserPresets((current) => upsertPresets(current, imported));
      setSelectedPresetId(imported[0].id);
    }
    const summary = `${imported.length} versión(es) importada(s).`;
    alert(rejected.length > 0 ? `${summary} No compatibles: ${rejected.join(', ')}.` : summary);
  };

  const handleSavePreset = () => {
    const selected = localPresets.find((preset) => preset.id === selectedPresetId);
    const suggestedLabel = selected?.label || cvData.personalInfo.title || 'Nueva versión';
    const label = window.prompt('Nombre de la versión local:', suggestedLabel)?.trim();
    if (!label) return;

    const id = slugifyPresetId(label);
    if (localPresets.some((preset) => preset.id === id)
      && !window.confirm(`Ya existe "${label}". ¿Quieres actualizarla?`)) return;

    const preset: CVPreset = {
      version: 1,
      id,
      label,
      data: structuredClone(cvData),
      ...(selected?.id === id && selected.default ? { default: true } : {}),
      ...(selected?.id === id && selected.ats ? { ats: structuredClone(selected.ats) } : {}),
    };
    setBrowserPresets((current) => upsertPresets(current, [preset]));
    setSelectedPresetId(id);
  };

  const handleSaveDerivedPreset = (preset: CVPreset) => {
    setBrowserPresets((current) => upsertPresets(current, [preset]));
    setSelectedPresetId(preset.id);
  };

  const handleLoadPresetFromOpportunities = (value: unknown, filename: string) => {
    try {
      const preset = parsePreset(value, filename.replace(/\.json$/i, ''));
      if (!window.confirm(`¿Cargar la versión "${preset.label}" en el Editor? Se sobrescribirá el CV actualmente visible.`)) return;
      setBrowserPresets((current) => upsertPresets(current, [preset]));
      setSelectedPresetId(preset.id);
      setCvData(structuredClone(preset.data));
      setActiveView('cv');
    } catch {
      window.alert('El archivo detectado no contiene un preset de CV válido.');
    }
  };

  const handleLoadSelectedPreset = () => {
    const preset = localPresets.find((item) => item.id === selectedPresetId);
    if (preset) loadPreset(preset.data, `la versión "${preset.label}"`);
  };

  const handleExportSelectedPreset = () => {
    const preset = localPresets.find((item) => item.id === selectedPresetId);
    if (!preset) return;
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const downloadUrl = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = downloadUrl;
    downloadAnchor.download = `${preset.id}.json`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(downloadUrl);
  };

  const handleDeleteSelectedPreset = () => {
    const preset = localPresets.find((item) => item.id === selectedPresetId);
    if (!preset) return;
    if (!browserPresets.some((item) => item.id === preset.id)) {
      alert('Esta versión proviene de presets.local. Elimina su archivo JSON para quitarla.');
      return;
    }
    if (!window.confirm(`¿Quitar del navegador la versión "${preset.label}"?`)) return;
    const remainingBrowserPresets = browserPresets.filter((item) => item.id !== preset.id);
    const remaining = upsertPresets(filePresets, remainingBrowserPresets);
    setBrowserPresets(remainingBrowserPresets);
    setSelectedPresetId(remaining.find((item) => item.id === preset.id)?.id ?? remaining[0]?.id ?? '');
  };

  const handleClearAll = () => {
    if (window.confirm('¿Estás seguro de que quieres limpiar todo el CV? Esto borrará permanentemente todo tu progreso actual.')) {
      setCvData(emptyData);
    }
  };

  return (
    <div className={`min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 flex flex-col font-sans ${isAtsPdfMode ? 'ats-pdf-mode' : ''}`}>
      
      {/* Top Header / Control Bar - Hidden during printing */}
      <header className="no-print sticky top-0 z-50 bg-slate-900 text-white px-4 py-3 md:px-6 shadow flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="text-center sm:text-left">
          <h1 className="text-base md:text-lg font-bold tracking-wide uppercase">
            CV Profesional
          </h1>
          <p className="text-[10px] md:text-xs text-slate-400 font-medium">
            Creador Minimalista de CV (ATS-Friendly)
          </p>
        </div>

        {!isAtsPdfMode && (
          <nav className="inline-flex max-w-full overflow-x-auto border border-slate-700 bg-slate-950 p-0.5" aria-label="Navegación principal">
            <button
              type="button"
              onClick={() => setActiveView('cv')}
              className={`h-8 shrink-0 whitespace-nowrap px-4 text-xs font-bold ${activeView === 'cv' ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}
              data-testid="show-cv"
            >
              Editor CV
            </button>
            <button
              type="button"
              onClick={() => setActiveView('linkedin')}
              className={`h-8 shrink-0 whitespace-nowrap px-4 text-xs font-bold ${activeView === 'linkedin' ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}
              data-testid="show-linkedin"
            >
              Asistente LinkedIn
            </button>
            <button
              type="button"
              onClick={() => setActiveView('opportunities')}
              className={`h-8 shrink-0 whitespace-nowrap px-4 text-xs font-bold ${activeView === 'opportunities' ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}
              data-testid="show-opportunities"
            >
              Oportunidades
            </button>
          </nav>
        )}
        
        {/* Top bar controls */}
        {activeView === 'cv' && <div className="flex flex-wrap items-center justify-center gap-2">
          {/* ATS PDF export */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            data-testid="export-ats-pdf"
            data-header-action="cv"
            className="!bg-slate-800 !text-white !border-slate-700 hover:!bg-slate-700 font-bold"
          >
            {isExportingPdf ? 'Generando PDF...' : 'Exportar PDF ATS'}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handlePrint}
            data-header-action="cv"
            className="!bg-slate-800 !text-slate-200 !border-slate-700 hover:!bg-slate-700"
          >
            Imprimir
          </Button>

          {pdfExportError && (
            <span className="text-xs text-red-300" role="alert">{pdfExportError}</span>
          )}

          {/* Reset button */}
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={handleClearAll}
            data-header-action="cv"
            className="!bg-red-950 !text-red-300 !border-red-900/50 hover:!bg-red-900"
          >
            Limpiar Todo
          </Button>
        </div>}
      </header>

      {/* Main Split Layout Workspace */}
      {activeView === 'linkedin' && !isAtsPdfMode ? (
        <main className="min-h-0 flex-1 overflow-hidden">
          <LinkedInErrorBoundary onReturnToCV={() => setActiveView('cv')}>
            <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-slate-600">Cargando asistente de LinkedIn…</div>}>
              <LinkedInWorkspaceView currentCV={cvData} presets={localPresets} selectedPresetId={selectedPresetId} />
            </Suspense>
          </LinkedInErrorBoundary>
        </main>
      ) : activeView === 'opportunities' && !isAtsPdfMode ? (
        <main className="min-h-0 flex-1 overflow-hidden">
          <OpportunityErrorBoundary onReturnToCV={() => setActiveView('cv')}>
            <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-slate-600">Cargando Radar de Oportunidades…</div>}>
              <OpportunityWorkspaceView
                currentCV={cvData}
                presets={localPresets}
                selectedPresetId={selectedPresetId}
                activeTheme={activeTheme}
                onSavePreset={handleSaveDerivedPreset}
                onGoToCV={() => setActiveView('cv')}
                onLoadCvPreset={handleLoadPresetFromOpportunities}
              />
            </Suspense>
          </OpportunityErrorBoundary>
        </main>
      ) : <main className="min-h-0 flex-1 grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
        
        {/* Left Side: Editor Form Panel - Hidden during printing */}
        <section className="no-print min-h-0 p-4 md:p-6 overflow-y-auto custom-scrollbar space-y-6">

          <section className="border-b border-slate-300 pb-4" aria-labelledby="local-presets-title">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-52 flex-1">
                <span id="local-presets-title" className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Versiones locales
                </span>
                <select
                  value={selectedPresetId}
                  onChange={(event) => setSelectedPresetId(event.target.value)}
                  data-testid="local-preset-select"
                  className="h-8 w-full border border-slate-300 bg-white px-2 text-xs text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none"
                >
                  <option value="">Sin versión seleccionada</option>
                  {localPresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>{preset.label}</option>
                  ))}
                </select>
              </label>

              <input
                type="file"
                accept=".json,application/json"
                multiple
                ref={presetInputRef}
                onChange={handleImportPresets}
                data-testid="import-local-presets-input"
                className="hidden"
              />
              <Button type="button" size="sm" variant="secondary" onClick={handleSavePreset}>
                Guardar actual
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => presetInputRef.current?.click()}
              >
                Importar JSON
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleLoadSelectedPreset}
                disabled={!selectedPresetId}
                data-testid="load-local-preset"
              >
                Cargar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleExportSelectedPreset}
                disabled={!selectedPresetId}
              >
                Exportar versión
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleDeleteSelectedPreset}
                disabled={!selectedPresetId}
              >
                Quitar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => loadPreset(initialData, 'la plantilla pública')}
                data-testid="load-public-template"
              >
                Plantilla base
              </Button>
            </div>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">
              Se guardan solo en este navegador. Exporta cada versión para conservarla como archivo privado.
            </p>
          </section>
          
          {/* Muestras Minimalistas de Color (Subtle Swatches) */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 select-none">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Información del Currículum
            </h2>
            
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-450">
                Estilo Editorial:
              </span>
              <div className="flex items-center gap-1.5 bg-white border border-slate-200/80 px-1.5 py-0.5 rounded shadow-3xs">
                <button
                  type="button"
                  onClick={() => setActiveTheme('graphite')}
                  className={`w-3 h-3 rounded-full bg-slate-500 cursor-pointer transition-all hover:scale-110 ${activeTheme === 'graphite' ? 'ring-1 ring-offset-2 ring-slate-800 scale-105' : 'opacity-85'}`}
                  title="Gris Grafito (Slate / Graphite)"
                />
                <button
                  type="button"
                  onClick={() => setActiveTheme('deepTeal')}
                  className={`w-3 h-3 rounded-full bg-teal-800 cursor-pointer transition-all hover:scale-110 ${activeTheme === 'deepTeal' ? 'ring-1 ring-offset-2 ring-slate-800 scale-105' : 'opacity-85'}`}
                  title="Teal Profundo (Deep Teal)"
                />
                <button
                  type="button"
                  onClick={() => setActiveTheme('navyInk')}
                  className={`w-3 h-3 rounded-full bg-indigo-950 cursor-pointer transition-all hover:scale-110 ${activeTheme === 'navyInk' ? 'ring-1 ring-offset-2 ring-slate-800 scale-105' : 'opacity-85'}`}
                  title="Navy Ink"
                />
                <button
                  type="button"
                  onClick={() => setActiveTheme('mutedOlive')}
                  className={`w-3 h-3 rounded-full bg-emerald-800 cursor-pointer transition-all hover:scale-110 ${activeTheme === 'mutedOlive' ? 'ring-1 ring-offset-2 ring-slate-800 scale-105' : 'opacity-85'}`}
                  title="Verde Sage (Muted Olive)"
                />
              </div>
            </div>
          </div>

          <PersonalForm
            personalInfo={cvData.personalInfo}
            summary={cvData.summary}
            onChangePersonalInfo={(info) => setCvData({ ...cvData, personalInfo: info })}
            onChangeSummary={(summary) => setCvData({ ...cvData, summary })}
          />

          <SkillsLanguagesForm
            skills={cvData.skills}
            onChangeSkills={(skills) => setCvData({ ...cvData, skills })}
            languages={cvData.languages}
            onChangeLanguages={(languages) => setCvData({ ...cvData, languages })}
          />

          <ProjectsForm
            projects={cvData.projects}
            onChangeProjects={(projects) => setCvData({ ...cvData, projects })}
          />

          <EducationForm
            education={cvData.education}
            onChangeEducation={(education) => setCvData({ ...cvData, education })}
          />

          <EducationForm
            education={cvData.courses}
            onChangeEducation={(courses) => setCvData({ ...cvData, courses })}
            title="Cursos Complementarios"
            itemLabel="Curso"
            emptyMessage="No se ha agregado ningun curso complementario."
          />

          <ExperienceForm
            experience={cvData.experience}
            onChangeExperience={(experience) => setCvData({ ...cvData, experience })}
          />
        </section>

        {/* Right Side: Live A4 Document Preview Panel */}
        <section className="resume-panel relative z-0 min-h-0 bg-slate-200/50 border-t lg:border-t-0 lg:border-l border-slate-200 overflow-hidden">
          <ResumePreview ref={resumeRef} data={cvData} activeTheme={activeTheme} />
        </section>

      </main>}
    </div>
  );
}

export default App;
