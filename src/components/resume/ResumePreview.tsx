import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { AccentTheme, CVData } from '../../types/resume';

interface ResumePreviewProps {
  data: CVData;
  activeTheme: AccentTheme;
}

// Configurable, highly desaturated, editorial-grade corporate themes
const ACCENT_THEMES = {
  graphite: {
    name: 'Gris Grafito',
    printClass: 'resume-theme-graphite',
    accentBar: 'bg-slate-800',
    titleText: 'text-slate-950',
    titleLine: 'bg-slate-400',
    secondaryText: 'text-slate-700'
  },
  deepTeal: {
    name: 'Teal Profundo',
    printClass: 'resume-theme-deep-teal',
    accentBar: 'bg-teal-700',
    titleText: 'text-teal-900',
    titleLine: 'bg-teal-900/20',
    secondaryText: 'text-teal-850/70'
  },
  navyInk: {
    name: 'Navy Ink',
    printClass: 'resume-theme-navy-ink',
    accentBar: 'bg-indigo-900',
    titleText: 'text-indigo-900',
    titleLine: 'bg-indigo-900/20',
    secondaryText: 'text-indigo-950/60'
  },
  mutedOlive: {
    name: 'Verde Sage',
    printClass: 'resume-theme-muted-olive',
    accentBar: 'bg-emerald-800',
    titleText: 'text-emerald-900',
    titleLine: 'bg-emerald-900/20',
    secondaryText: 'text-emerald-950/60'
  }
};

const PAGE_CONTENT_HEIGHT_MM = 273;
const PAGE_COUNT_EPSILON_PX = 2;
const CSS_PIXELS_PER_MM = 96 / 25.4;
const A4_WIDTH_PX = 210 * CSS_PIXELS_PER_MM;
const A4_HEIGHT_PX = 297 * CSS_PIXELS_PER_MM;
const PREVIEW_HORIZONTAL_PADDING_PX = 40;
const PREVIEW_VERTICAL_PADDING_PX = 72;
const MIN_SCALE = 0.4;
const MAX_SCALE = 1.2;

const clampScale = (value: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, parseFloat(value.toFixed(2))));

const scaleForContainer = (container: HTMLDivElement | null, fitHeight: boolean) => {
  if (!container) return 1;
  const widthScale = (container.clientWidth - PREVIEW_HORIZONTAL_PADDING_PX) / A4_WIDTH_PX;
  if (!fitHeight) return clampScale(Math.min(1, widthScale));
  const heightScale = (container.clientHeight - PREVIEW_VERTICAL_PADDING_PX) / A4_HEIGHT_PX;
  return clampScale(Math.min(1, widthScale, heightScale));
};

const SKILL_GROUPS = [
  { label: 'Backend', ids: ['sk-csharp', 'sk-dotnet', 'sk-aspnet-core', 'sk-rest-apis', 'sk-graphql', 'sk-node', 'sk-api-dev'] },
  { label: 'Acceso a datos', ids: ['sk-ef', 'sk-linq'] },
  { label: 'Bases de datos', ids: ['sk-sql', 'sk-sql-server', 'sk-firebase', 'sk-rel-db'] },
  { label: 'Frontend', ids: ['sk-react', 'sk-apollo-client', 'sk-angular', 'sk-typescript', 'sk-tailwind', 'sk-javascript', 'sk-web-apps', 'sk-fe-be'] },
  { label: 'Herramientas y análisis', compactLabel: 'Herramientas', ids: ['sk-git', 'sk-github', 'sk-postman', 'sk-docker', 'sk-docker-compose', 'sk-scrum', 'sk-systems-analysis', 'sk-business-flow', 'sk-maintenance', 'sk-enterprise-systems', 'sk-data-control'] },
  { label: 'Conocimientos introductorios', compactLabel: 'Familiaridad con', ids: ['sk-mvc', 'sk-razor', 'sk-ado'] },
] as const;

export const ResumePreview = React.forwardRef<HTMLDivElement, ResumePreviewProps>(
  ({ data, activeTheme }, ref) => {
    const { personalInfo, summary, experience, education, courses, projects, skills, languages } = data;

    // Filter visible items that are not explicitly hidden
    const visibleExperience = useMemo(() => experience.filter(item => !item.hidden), [experience]);
    const visibleEducation = useMemo(() => education.filter(item => !item.hidden), [education]);
    const visibleCourses = useMemo(() => courses.filter(item => !item.hidden), [courses]);
    const visibleProjects = useMemo(() => projects.filter(item => !item.hidden), [projects]);
    const visibleSkills = useMemo(() => skills.filter(item => !item.hidden), [skills]);
    const visibleLanguages = useMemo(() => languages.filter(item => !item.hidden), [languages]);
    const groupedSkills = useMemo(() => {
      const assignedIds = new Set<string>();
      const groups = SKILL_GROUPS.map((group) => {
        const items = visibleSkills.filter((skill) => group.ids.some((id) => id === skill.id));
        items.forEach((item) => assignedIds.add(item.id));
        const label = data.layout === 'compact' && 'compactLabel' in group
          ? group.compactLabel
          : group.label;
        return { label, items };
      }).filter((group) => group.items.length > 0);
      const ungrouped = visibleSkills.filter((skill) => !assignedIds.has(skill.id));
      return ungrouped.length > 0
        ? [...groups, { label: 'Otras competencias', items: ungrouped }]
        : groups;
    }, [data.layout, visibleSkills]);

    const [scale, setScale] = useState(1.0);
    const previewScrollRef = useRef<HTMLDivElement>(null);
    const scaleWasManuallyChanged = useRef(false);

    const handleZoom = (amount: number) => {
      scaleWasManuallyChanged.current = true;
      setScale((previous) => clampScale(previous + amount));
    };

    const handleResetZoom = () => {
      scaleWasManuallyChanged.current = true;
      setScale(scaleForContainer(previewScrollRef.current, true));
    };

    useEffect(() => {
      const container = previewScrollRef.current;
      if (!container) return;
      const fitToWidth = () => {
        if (!scaleWasManuallyChanged.current) setScale(scaleForContainer(container, false));
      };
      const resizeObserver = new ResizeObserver(fitToWidth);
      resizeObserver.observe(container);
      fitToWidth();
      return () => resizeObserver.disconnect();
    }, []);

    const externalUrl = (value: string) => /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const phoneUrl = personalInfo.whatsapp
      ? `https://wa.me/${personalInfo.whatsapp.replace(/\D/g, '')}`
      : `tel:${personalInfo.phone}`;

    // Contact data stays as real text and links so Chromium preserves PDF annotations.
    const activeContacts = [
      { key: 'email', value: personalInfo.email, render: () => <a href={`mailto:${personalInfo.email}`} className="hover:text-slate-800 transition-colors">{personalInfo.email}</a> },
      { key: 'phone', value: personalInfo.phone, render: () => <a href={phoneUrl} target={personalInfo.whatsapp ? '_blank' : undefined} rel={personalInfo.whatsapp ? 'noopener noreferrer' : undefined} className="hover:text-slate-800 transition-colors">{personalInfo.phone}</a> },
      { key: 'location', value: personalInfo.location, render: () => <span>{personalInfo.location}</span> },
      { key: 'linkedin', value: personalInfo.linkedin, render: () => <a href={externalUrl(personalInfo.linkedin)} className="font-medium text-slate-800 hover:text-slate-950 transition-colors">{personalInfo.linkedin}</a> },
      { key: 'github', value: personalInfo.github, render: () => <a href={externalUrl(personalInfo.github)} className="font-medium text-slate-800 hover:text-slate-950 transition-colors">{personalInfo.github}</a> },
      { key: 'website', value: personalInfo.website, render: () => <a href={externalUrl(personalInfo.website ?? '')} className="font-medium text-slate-800 hover:text-slate-950 transition-colors">{personalInfo.website}</a> }
    ].filter(item => !!item.value);
    const contactRows = [activeContacts.slice(0, 3), activeContacts.slice(3)]
      .filter((row) => row.length > 0);
    const isCompactLayout = data.layout === 'compact';

    // Refs and states for multi-page computation
    const contentRef = useRef<HTMLDivElement>(null);
    const [pageCount, setPageCount] = useState(1);
    const [isPdfReady, setIsPdfReady] = useState(false);

    // Measure after React commits twice so the PDF signal reflects the final paginated DOM.
    useEffect(() => {
      let measureFrame = 0;
      let readyFrame = 0;

      const checkOverflow = () => {
        const el = contentRef.current;
        if (!el) return;
        const pageHeight = el.parentElement?.clientHeight ?? 0;
        if (pageHeight <= 0) return;
        const scrollHeight = el.scrollHeight;
        const neededPages = Math.ceil((scrollHeight - PAGE_COUNT_EPSILON_PX) / pageHeight);
        setPageCount(Math.max(1, neededPages));
      };

      const scheduleMeasurement = () => {
        setIsPdfReady(false);
        cancelAnimationFrame(measureFrame);
        cancelAnimationFrame(readyFrame);
        measureFrame = requestAnimationFrame(() => {
          checkOverflow();
          readyFrame = requestAnimationFrame(() => setIsPdfReady(true));
        });
      };

      const resizeObserver = new ResizeObserver(scheduleMeasurement);
      if (contentRef.current) resizeObserver.observe(contentRef.current);
      window.addEventListener('resize', scheduleMeasurement);
      scheduleMeasurement();

      return () => {
        resizeObserver.disconnect();
        window.removeEventListener('resize', scheduleMeasurement);
        cancelAnimationFrame(measureFrame);
        cancelAnimationFrame(readyFrame);
      };
    }, [data, visibleExperience, visibleEducation, visibleCourses, visibleProjects, visibleSkills, visibleLanguages]);

    const theme = ACCENT_THEMES[activeTheme];

    return (
      <div
        className="resume-preview-shell isolate w-full flex flex-col items-center bg-slate-100 h-full overflow-hidden"
        data-preview-page-count={pageCount}
      >
        <div className="relative z-0 shrink-0 w-full bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between no-print shadow-xs select-none">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Visualización:</span>
              <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200/80 px-1.5 py-0.5 rounded shadow-2xs">
                {Math.round(scale * 100)}%
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {/* Zoom Out Button */}
            <button
              onClick={() => handleZoom(-0.05)}
              className="p-1 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 hover:border-slate-300 active:bg-slate-200 active:border-slate-300 transition-all cursor-pointer shadow-2xs"
              title="Reducir Zoom"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
              </svg>
            </button>
            
            {/* Slider */}
            <input
              type="range"
              min="0.4"
              max="1.2"
              step="0.01"
              value={scale}
              onChange={(e) => {
                scaleWasManuallyChanged.current = true;
                setScale(parseFloat(e.target.value));
              }}
              className="w-24 md:w-36 accent-slate-700 cursor-pointer h-1 bg-slate-200 rounded-lg appearance-none"
            />
            
            {/* Zoom In Button */}
            <button
              onClick={() => handleZoom(0.05)}
              className="p-1 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 hover:border-slate-300 active:bg-slate-200 active:border-slate-300 transition-all cursor-pointer shadow-2xs"
              title="Aumentar Zoom"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </button>
            
            <div className="h-4 w-px bg-slate-200" />
            
            {/* Auto-fit "Ajustar" Button */}
            <button
              onClick={handleResetZoom}
              className="text-[11px] font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 active:bg-slate-100 px-2.5 py-1 rounded transition-all cursor-pointer shadow-2xs"
            >
              Ajustar
            </button>
          </div>
        </div>

        {/* Scrollable Area for Preview */}
        <div
          ref={previewScrollRef}
          className="resume-preview-scroll w-full flex-1 overflow-auto custom-scrollbar flex justify-center py-8 px-4 bg-slate-100"
        >
          {/* Boundary box container to prevent massive empty whitespace and ensure smooth layout flow */}
          <div
            style={{
              width: `${210 * scale}mm`,
              height: `${(297 * pageCount + 8 * (pageCount - 1)) * scale}mm`, // Dynamic boundary height including page gaps
              flexShrink: 0,
            }}
            className="resume-preview-boundary flex justify-center items-start overflow-hidden"
          >
            {/* visual-wrapper (scaled for screen) - Applied transform scale EXCLUSIVELY here */}
            <div
              className="resume-preview-scale overflow-hidden flex flex-col justify-start items-center flex-shrink-0"
              style={{
                width: '210mm',
                transform: `scale(${scale})`,
                transformOrigin: 'top center',
              }}
            >
              {/* resume-print-target-container (physically fixed parent) - SINGLE SOURCE OF TRUTH FOR PRINT */}
              <div
                ref={ref}
                data-pdf-ready={isPdfReady ? 'true' : 'false'}
                className="resume-print-root w-full flex flex-col justify-start items-center bg-transparent"
                style={{
                  width: '210mm',
                  boxSizing: 'border-box',
                }}
              >
                {Array.from({ length: pageCount }).map((_, p) => (
                  <React.Fragment key={p}>
                    {/* resume-print-target (physically A4) */}
                    <div
                      className={`resume-print-target ${theme.printClass} ${isCompactLayout ? 'resume-layout-compact' : 'resume-layout-standard'} bg-white px-[15mm] py-[12mm] text-slate-900 text-left font-sans flex flex-col justify-between overflow-hidden relative ${p > 0 ? 'resume-print-page-clone' : ''}`}
                      style={{
                        width: '210mm',
                        height: '297mm',
                        boxSizing: 'border-box',
                        breakAfter: 'page',
                        pageBreakAfter: 'always',
                      }}
                    >
                      {/* Left Accent Line - Refined 2px Vertical Editorial Brand Signature */}
                      <span className={`resume-accent-line absolute left-[8mm] top-[8mm] bottom-[8mm] w-[4px] pointer-events-none ${theme.accentBar}`}></span>

                      {/* Internal bounded content */}
                      <div className="resume-print-inner h-full overflow-hidden flex flex-col justify-between">
                        <div
                          className="resume-content-viewport"
                          style={{
                            height: `${PAGE_CONTENT_HEIGHT_MM}mm`,
                            overflow: 'hidden',
                            position: 'relative'
                          }}
                        >
                          <div 
                            className="resume-content-flow flex flex-col gap-[4.5mm]"
                            ref={p === 0 ? contentRef : undefined}
                            style={{
                              transform: `translateY(${p * -PAGE_CONTENT_HEIGHT_MM}mm)`,
                              transformOrigin: 'top center'
                            }}
                          >
                            
                            {/* Header / Personal Info */}
                            {personalInfo.profileImage ? (
                              <div className="resume-header flex flex-row items-start justify-between pb-2.5 gap-4">
                                {/* Text on Left */}
                                <div className="text-left flex-1">
                                  <h1 className="text-[26px] font-sans font-bold text-slate-900 tracking-tight mb-0.5">
                                    {personalInfo.name || 'Tu Nombre Completo'}
                                  </h1>
                                  <p className="resume-professional-title text-[11px] font-sans font-semibold uppercase tracking-normal text-slate-700 mb-2">
                                    {personalInfo.title || 'Tu Título Profesional'}
                                  </p>
                                  
                                  {/* Contact Bar */}
                                  <div className="resume-contact-rows flex flex-col items-start gap-1 text-[11px] text-slate-700 tracking-wide font-sans">
                                    {contactRows.map((row, rowIndex) => (
                                      <div key={rowIndex} className="flex flex-wrap justify-start items-center gap-x-3 gap-y-1">
                                        {row.map((contact, index) => (
                                          <div key={contact.key} className="inline-flex items-center shrink-0">
                                            {contact.render()}
                                            {index < row.length - 1 && (
                                              <span className="ml-3 text-slate-400 select-none">|</span>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                {/* Photo on Right */}
                                <img 
                                  src={personalInfo.profileImage} 
                                  alt="Foto de perfil" 
                                  className="w-20 h-20 rounded-full object-cover border border-slate-100 flex-shrink-0"
                                />
                              </div>
                            ) : (
                              <div className="resume-header text-center pb-2.5">
                                <h1 className="text-[26px] font-sans font-bold text-slate-900 tracking-tight mb-0.5">
                                  {personalInfo.name || 'Tu Nombre Completo'}
                                </h1>
                                <p className="resume-professional-title text-[11px] font-sans font-semibold uppercase tracking-normal text-slate-700 mb-2.5">
                                  {personalInfo.title || 'Tu Título Profesional'}
                                </p>

                                {/* Contact Bar (Centered) */}
                                <div className="w-full flex justify-center">
                                  <div className="resume-contact-rows flex flex-col items-center gap-1 text-[11px] text-slate-700 tracking-wide font-sans">
                                    {contactRows.map((row, rowIndex) => (
                                      <div key={rowIndex} className="flex flex-wrap justify-center items-center gap-x-3 gap-y-1">
                                        {row.map((contact, index) => (
                                          <div key={contact.key} className="inline-flex items-center shrink-0">
                                            {contact.render()}
                                            {index < row.length - 1 && (
                                              <span className="ml-3 text-slate-400 select-none">|</span>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Summary / Profile Section */}
                            {summary && (
                              <section className="cv-section" style={{ order: 1 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Perfil Profesional
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                <div className="cv-section-content">
                                  <p className="text-[13px] text-slate-800 leading-normal text-justify whitespace-pre-line">
                                    {summary}
                                  </p>
                                </div>
                              </section>
                            )}

                            {/* Skills Section */}
                            {visibleSkills.length > 0 && (
                              <section className="cv-section" style={{ order: 2 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Competencias Técnicas
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                <div className="cv-section-content cv-skill-groups text-[12.5px] text-slate-800 leading-relaxed font-sans">
                                  {groupedSkills.map((group) => (
                                    <div key={group.label} className="cv-skill-group">
                                      <span className={`font-bold ${theme.titleText}`}>{group.label}:</span>
                                      <span>{group.items.map((skill) => skill.name).join(' | ')}</span>
                                    </div>
                                  ))}
                                </div>
                              </section>
                            )}

                            {/* Experience Section */}
                            {visibleExperience.length > 0 && (
                              <section className="cv-section" style={{ order: 6 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Experiencia Laboral
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                
                                <div className="cv-section-content space-y-2.5">
                                  {visibleExperience.map((item) => (
                                    <div key={item.id} className="cv-entry">
                                      {isCompactLayout ? (
                                        <div className="flex justify-between items-baseline mb-1 gap-3">
                                          <span className="text-[13px] font-sans">
                                            <span className={`font-bold ${theme.titleText}`}>
                                              {item.role || 'Puesto / Rol'}
                                            </span>
                                            <span className="font-medium text-slate-800"> | {item.company || 'Empresa'}</span>
                                          </span>
                                          <span className={`text-xs ${theme.secondaryText} font-medium font-sans whitespace-nowrap`}>
                                            {(item.startDate || item.endDate) ? `${item.startDate} - ${item.endDate}` : ''}
                                          </span>
                                        </div>
                                      ) : (
                                        <>
                                          <div className="flex justify-between items-baseline mb-0.5">
                                            <span className={`text-[13px] font-bold ${theme.titleText} font-sans`}>
                                              {item.role || 'Puesto / Rol'}
                                            </span>
                                            <span className={`text-xs ${theme.secondaryText} font-medium font-sans whitespace-nowrap ml-2`}>
                                              {(item.startDate || item.endDate) ? `${item.startDate} - ${item.endDate}` : ''}
                                            </span>
                                          </div>
                                          <div className="flex justify-between items-baseline mb-1">
                                            <span className="text-[13px] font-medium text-slate-800 font-sans">
                                              {item.company || 'Empresa'}
                                            </span>
                                            {item.location && (
                                              <span className={`text-xs ${theme.secondaryText} italic font-sans`}>
                                                {item.location}
                                              </span>
                                            )}
                                          </div>
                                        </>
                                      )}

                                      {/* Job Description */}
                                      {item.description && (
                                        <p className="text-[12.5px] text-slate-800 leading-relaxed whitespace-pre-line text-justify pl-0.5">
                                          {item.description}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </section>
                            )}

                            {/* Education Section */}
                            {visibleEducation.length > 0 && (
                              <section className="cv-section" style={{ order: 4 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Formación Académica
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />

                                <div className="cv-section-content space-y-2.5">
                                  {visibleEducation.map((item) => (
                                    <div key={item.id} className="cv-entry">
                                      {/* Edu Header Row 1 */}
                                      <div className="flex justify-between items-baseline mb-0.5">
                                        <span className={`text-[13px] font-bold ${theme.titleText} font-sans`}>
                                          {item.degree || 'Título o Certificación'}
                                        </span>
                                        <span className={`text-xs ${theme.secondaryText} font-medium font-sans whitespace-nowrap ml-2`}>
                                          {(item.startDate || item.endDate) ? `${item.startDate} - ${item.endDate}` : ''}
                                        </span>
                                      </div>
                                      
                                      {/* Edu Header Row 2 */}
                                      <div className="flex justify-between items-baseline mb-1">
                                        <span className="text-[13px] font-medium text-slate-800 font-sans">
                                          {item.institution || 'Institución'}
                                        </span>
                                        {item.location && (
                                          <span className={`text-xs ${theme.secondaryText} italic font-sans`}>
                                            {item.location}
                                          </span>
                                        )}
                                      </div>
                                      
                                      {/* Edu Description */}
                                      {item.description && (
                                        <p className="text-[12.5px] text-slate-800 leading-relaxed pl-0.5 whitespace-pre-line text-justify">
                                          {item.description}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </section>
                            )}

                            {/* Courses Section */}
                            {visibleCourses.length > 0 && (
                              <section className="cv-section" style={{ order: 5 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Cursos Complementarios
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                <div className="cv-section-content space-y-2">
                                  {visibleCourses.map((item) => (
                                    <div key={item.id} className="cv-entry">
                                      <div className="flex justify-between items-baseline mb-0.5">
                                        <span className={`text-[13px] font-bold ${theme.titleText} font-sans`}>
                                          {item.degree || 'Curso'}
                                        </span>
                                        <span className={`text-xs ${theme.secondaryText} font-medium font-sans whitespace-nowrap ml-2`}>
                                          {(item.startDate || item.endDate) ? `${item.startDate} - ${item.endDate}` : ''}
                                        </span>
                                      </div>
                                      <div className="flex justify-between items-baseline mb-1">
                                        <span className="text-[13px] font-medium text-slate-800 font-sans">
                                          {item.institution || 'Institución'}
                                        </span>
                                        {item.location && (
                                          <span className={`text-xs ${theme.secondaryText} italic font-sans`}>
                                            {item.location}
                                          </span>
                                        )}
                                      </div>
                                      {item.description && (
                                        <p className="text-[12.5px] text-slate-800 leading-relaxed pl-0.5 whitespace-pre-line text-justify">
                                          {item.description}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </section>
                            )}

                            {/* Projects Section */}
                            {visibleProjects.length > 0 && (
                              <section className="cv-section" style={{ order: 3 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Proyectos Técnicos
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                
                                <div className="cv-section-content space-y-2.5">
                                  {visibleProjects.map((item) => (
                                    <div key={item.id} className="cv-entry">
                                      {/* Project Header Row 1 */}
                                      <div className="flex justify-between items-baseline mb-0.5">
                                        <span className={`text-[13px] font-bold ${theme.titleText} font-sans`}>
                                          {item.name || 'Nombre del Proyecto'}
                                        </span>
                                        <span className={`text-xs ${theme.secondaryText} font-medium font-sans whitespace-nowrap ml-2`}>
                                          {(item.startDate || item.endDate) ? `${item.startDate} - ${item.endDate}` : ''}
                                        </span>
                                      </div>
                                      
                                      {/* Project Header Row 2 */}
                                      <div className="flex justify-between items-baseline mb-1">
                                        <span className="text-[13px] font-medium text-slate-800 font-sans">
                                          {item.role || 'Rol'}
                                        </span>
                                        {item.url && (
                                          <a
                                            href={externalUrl(item.url)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`text-xs ${theme.secondaryText} hover:text-slate-700 hover:underline font-sans transition-colors ml-3 shrink-0`}
                                          >
                                            {item.url}
                                          </a>
                                        )}
                                      </div>
                                      
                                      {/* Project Description */}
                                      {item.description && (
                                        <p className="text-[12.5px] text-slate-800 leading-relaxed pl-0.5 whitespace-pre-line text-justify">
                                          {item.description}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </section>
                            )}

                            {/* Languages Section */}
                            {visibleLanguages.length > 0 && (
                              <section className="cv-section pt-1" style={{ order: 7 }}>
                                <h2 className={`resume-section-heading text-[11px] font-sans font-bold uppercase tracking-widest ${theme.titleText} mb-0.5`}>
                                  Idiomas
                                </h2>
                                <hr className={`section-divider ${theme.titleLine}`} />
                                <div className="cv-section-content cv-entry text-[12.5px] text-slate-800 leading-relaxed font-sans">
                                  {visibleLanguages.map((l, index) => (
                                    <span key={l.id}>
                                      <span className={`font-semibold ${theme.titleText}`}>{l.name}</span>
                                      {l.level && <span className={theme.secondaryText}>: {l.level}</span>}
                                      {index < visibleLanguages.length - 1 ? ' | ' : ''}
                                    </span>
                                  ))}
                                </div>
                              </section>
                            )}

                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Page Gap - Google Docs style visual separation */}
                    {p < pageCount - 1 && (
                      <div className="h-6 w-[210mm] bg-slate-200/80 border-y border-slate-300/40 no-print flex items-center justify-center select-none shrink-0 my-2">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                          Página {p + 1} | Salto de Hoja
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

ResumePreview.displayName = 'ResumePreview';
