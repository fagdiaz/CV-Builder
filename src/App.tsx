import { useState, useEffect, useRef } from 'react';
import { useReactToPrint } from 'react-to-print';
import { CVData } from './types/resume';
import { initialData } from './data/initialData';

// UI components
import { Button } from './components/ui/Button';

// Editor Forms
import { PersonalForm } from './components/editor/PersonalForm';
import { ExperienceForm } from './components/editor/ExperienceForm';
import { EducationForm } from './components/editor/EducationForm';
import { ProjectsForm } from './components/editor/ProjectsForm';
import { SkillsLanguagesForm } from './components/editor/SkillsLanguagesForm';

// Resume Preview
import { ResumePreview } from './components/resume/ResumePreview';

export type AccentTheme = 'graphite' | 'deepTeal' | 'navyInk' | 'mutedOlive';

const LOCAL_STORAGE_KEY = 'cv_builder_mvp_data';

const emptyData: CVData = {
  personalInfo: {
    name: '',
    title: '',
    email: '',
    phone: '',
    location: '',
    linkedin: '',
    github: '',
    website: ''
  },
  summary: '',
  experience: [],
  education: [],
  projects: [],
  skills: [],
  languages: []
};
const sanitizeAndValidateCVData = (data: any): CVData => {
  const safePersonalInfo = {
    name: typeof data?.personalInfo?.name === 'string' ? data.personalInfo.name.substring(0, 100) : '',
    title: typeof data?.personalInfo?.title === 'string' ? data.personalInfo.title.substring(0, 100) : '',
    email: typeof data?.personalInfo?.email === 'string' ? data.personalInfo.email.substring(0, 100) : '',
    phone: typeof data?.personalInfo?.phone === 'string' ? data.personalInfo.phone.substring(0, 50) : '',
    location: typeof data?.personalInfo?.location === 'string' ? data.personalInfo.location.substring(0, 100) : '',
    linkedin: typeof data?.personalInfo?.linkedin === 'string' ? data.personalInfo.linkedin.substring(0, 100) : '',
    github: typeof data?.personalInfo?.github === 'string' ? data.personalInfo.github.substring(0, 100) : '',
    website: typeof data?.personalInfo?.website === 'string' ? data.personalInfo.website.substring(0, 100) : ''
  };

  const safeSummary = typeof data?.summary === 'string' ? data.summary.substring(0, 2000) : '';

  const safeExperience = Array.isArray(data?.experience) 
    ? data.experience.map((exp: any, index: number) => ({
        id: typeof exp?.id === 'string' ? exp.id : `exp-imported-${index}-${Date.now()}`,
        company: typeof exp?.company === 'string' ? exp.company.substring(0, 100) : '',
        role: typeof exp?.role === 'string' ? exp.role.substring(0, 100) : '',
        startDate: typeof exp?.startDate === 'string' ? exp.startDate.substring(0, 30) : '',
        endDate: typeof exp?.endDate === 'string' ? exp.endDate.substring(0, 30) : '',
        location: typeof exp?.location === 'string' ? exp.location.substring(0, 100) : '',
        description: typeof exp?.description === 'string' ? exp.description.substring(0, 2000) : '',
        hidden: typeof exp?.hidden === 'boolean' ? exp.hidden : false
      }))
    : [];

  const safeEducation = Array.isArray(data?.education) 
    ? data.education.map((edu: any, index: number) => ({
        id: typeof edu?.id === 'string' ? edu.id : `edu-imported-${index}-${Date.now()}`,
        institution: typeof edu?.institution === 'string' ? edu.institution.substring(0, 100) : '',
        degree: typeof edu?.degree === 'string' ? edu.degree.substring(0, 100) : '',
        startDate: typeof edu?.startDate === 'string' ? edu.startDate.substring(0, 30) : '',
        endDate: typeof edu?.endDate === 'string' ? edu.endDate.substring(0, 30) : '',
        location: typeof edu?.location === 'string' ? edu.location.substring(0, 100) : '',
        description: typeof edu?.description === 'string' ? edu.description.substring(0, 2000) : '',
        hidden: typeof edu?.hidden === 'boolean' ? edu.hidden : false
      }))
    : [];

  const safeProjects = Array.isArray(data?.projects) 
    ? data.projects.map((proj: any, index: number) => ({
        id: typeof proj?.id === 'string' ? proj.id : `proj-imported-${index}-${Date.now()}`,
        name: typeof proj?.name === 'string' ? proj.name.substring(0, 100) : '',
        role: typeof proj?.role === 'string' ? proj.role.substring(0, 100) : '',
        startDate: typeof proj?.startDate === 'string' ? proj.startDate.substring(0, 30) : '',
        endDate: typeof proj?.endDate === 'string' ? proj.endDate.substring(0, 30) : '',
        url: typeof proj?.url === 'string' ? proj.url.substring(0, 100) : '',
        description: typeof proj?.description === 'string' ? proj.description.substring(0, 2000) : '',
        hidden: typeof proj?.hidden === 'boolean' ? proj.hidden : false
      }))
    : [];

  const safeSkills = Array.isArray(data?.skills) 
    ? data.skills.map((s: any, index: number) => ({
        id: typeof s?.id === 'string' ? s.id : `sk-imported-${index}-${Date.now()}`,
        name: typeof s?.name === 'string' ? s.name.substring(0, 50) : '',
        hidden: typeof s?.hidden === 'boolean' ? s.hidden : false
      })).filter((s: any) => s.name !== '')
    : [];

  const safeLanguages = Array.isArray(data?.languages) 
    ? data.languages.map((l: any, index: number) => ({
        id: typeof l?.id === 'string' ? l.id : `lang-imported-${index}-${Date.now()}`,
        name: typeof l?.name === 'string' ? l.name.substring(0, 50) : '',
        level: typeof l?.level === 'string' ? l.level.substring(0, 50) : '',
        hidden: typeof l?.hidden === 'boolean' ? l.hidden : false
      })).filter((l: any) => l.name !== '')
    : [];

  return {
    personalInfo: safePersonalInfo,
    summary: safeSummary,
    experience: safeExperience,
    education: safeEducation,
    projects: safeProjects,
    skills: safeSkills,
    languages: safeLanguages
  };
};

function App() {
  const [cvData, setCvData] = useState<CVData>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return sanitizeAndValidateCVData(parsed);
      } catch (e) {
        console.error('Error loading saved CV data, resetting.', e);
      }
    }
    return initialData;
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resumeRef = useRef<HTMLDivElement>(null);
  const [activeTheme, setActiveTheme] = useState<AccentTheme>('graphite');

  // Auto-save to localStorage
  useEffect(() => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(cvData));
  }, [cvData]);

  // Printing handler using react-to-print hook
  const handlePrint = useReactToPrint({
    contentRef: resumeRef,
    documentTitle: cvData.personalInfo.name
      ? `CV_${cvData.personalInfo.name.replace(/\s+/g, '_')}`
      : 'CV_Profesional',
  });

  // Import JSON handler
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawParsed = JSON.parse(event.target?.result as string);
        const parsed = sanitizeAndValidateCVData(rawParsed);
        if (parsed && parsed.personalInfo && (parsed.personalInfo.name || parsed.summary || parsed.experience.length > 0)) {
          setCvData(parsed);
          alert('¡Datos del CV cargados con éxito de forma segura!');
        } else {
          alert('El archivo no parece ser un JSON de CV compatible o está vacío.');
        }
      } catch (err) {
        alert('Error al leer el archivo JSON. Asegúrate de que tenga un formato correcto.');
      }
    };
    reader.readAsText(file);
    // Reset file input value to allow uploading the same file again
    if (e.target) e.target.value = '';
  };

  // Export JSON handler
  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(cvData, null, 2));
    const downloadAnchor = document.createElement('a');
    
    const filename = cvData.personalInfo.name
      ? `CV_${cvData.personalInfo.name.replace(/\s+/g, '_')}_data.json`
      : 'cv_data.json';

    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Restores sample data
  const handleLoadSample = () => {
    if (window.confirm('¿Quieres cargar el CV de ejemplo? Se sobrescribirá tu información actual.')) {
      setCvData(initialData);
    }
  };

  // Resets to completely blank
  const handleClearAll = () => {
    if (window.confirm('¿Estás seguro de que quieres limpiar todo el CV? Esto borrará permanentemente todo tu progreso actual.')) {
      setCvData(emptyData);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      
      {/* Top Header / Control Bar - Hidden during printing */}
      <header className="no-print sticky top-0 z-10 bg-slate-900 text-white px-4 py-3 md:px-6 shadow flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-center sm:text-left">
          <h1 className="text-base md:text-lg font-bold tracking-wide uppercase">
            CV Profesional
          </h1>
          <p className="text-[10px] md:text-xs text-slate-400 font-medium">
            Creador Minimalista de CV (ATS-Friendly)
          </p>
        </div>
        
        {/* Top bar controls */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* Print button */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handlePrint}
            className="!bg-slate-800 !text-white !border-slate-700 hover:!bg-slate-700 font-bold"
          >
            Imprimir / Guardar PDF
          </Button>

          {/* Import JSON */}
          <input
            type="file"
            accept=".json"
            ref={fileInputRef}
            onChange={handleImportJSON}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="!bg-slate-800 !text-slate-200 !border-slate-700 hover:!bg-slate-700"
          >
            Importar JSON
          </Button>

          {/* Export JSON */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExportJSON}
            className="!bg-slate-800 !text-slate-200 !border-slate-700 hover:!bg-slate-700"
          >
            Exportar JSON
          </Button>

          {/* Load Sample */}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleLoadSample}
            className="!bg-slate-800 !text-slate-300 !border-slate-700 hover:!bg-slate-700"
          >
            Ejemplo
          </Button>

          {/* Reset button */}
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={handleClearAll}
            className="!bg-red-950 !text-red-300 !border-red-900/50 hover:!bg-red-900"
          >
            Limpiar Todo
          </Button>
        </div>
      </header>

      {/* Main Split Layout Workspace */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 overflow-hidden h-[calc(100vh-64px)] lg:h-[calc(100vh-56px)]">
        
        {/* Left Side: Editor Form Panel - Hidden during printing */}
        <section className="no-print p-4 md:p-6 overflow-y-auto custom-scrollbar space-y-6">
          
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

          <ExperienceForm
            experience={cvData.experience}
            onChangeExperience={(experience) => setCvData({ ...cvData, experience })}
          />

          <EducationForm
            education={cvData.education}
            onChangeEducation={(education) => setCvData({ ...cvData, education })}
          />

          <ProjectsForm
            projects={cvData.projects}
            onChangeProjects={(projects) => setCvData({ ...cvData, projects })}
          />

          <SkillsLanguagesForm
            skills={cvData.skills}
            onChangeSkills={(skills) => setCvData({ ...cvData, skills })}
            languages={cvData.languages}
            onChangeLanguages={(languages) => setCvData({ ...cvData, languages })}
          />
        </section>

        {/* Right Side: Live A4 Document Preview Panel */}
        <section className="bg-slate-200/50 border-t lg:border-t-0 lg:border-l border-slate-200 overflow-y-auto">
          <ResumePreview ref={resumeRef} data={cvData} activeTheme={activeTheme} />
        </section>

      </main>
    </div>
  );
}

export default App;
