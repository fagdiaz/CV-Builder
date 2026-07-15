import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { createLinkedInId, safeHttpUrl } from '../model/schema';
import type {
  LinkedInEducation,
  LinkedInFeaturedItem,
  LinkedInPostDraft,
  LinkedInProfileSnapshot,
  LinkedInProject,
  LinkedInSection,
  LinkedInSkill,
  LinkedInSnapshotVerification,
} from '../model/types';
import { profileTextForSection } from '../utils/cvAdapter';

interface ProfileEditorProps {
  profile: LinkedInProfileSnapshot;
  mode: 'current' | 'draft';
  section: LinkedInSection;
  headlineLimit: number;
  aboutLimit: number;
  profileUrl: string;
  onSectionChange: (section: LinkedInSection) => void;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (section: LinkedInSection, entityId: string, text: string, open: boolean) => void;
  verification?: LinkedInSnapshotVerification;
  unverifiedOnly?: boolean;
}

const sections: { id: LinkedInSection; label: string }[] = [
  { id: 'headline', label: 'Titular' },
  { id: 'about', label: 'Acerca de' },
  { id: 'experience', label: 'Experiencia' },
  { id: 'education', label: 'Formación' },
  { id: 'projects', label: 'Proyectos' },
  { id: 'skills', label: 'Aptitudes' },
  { id: 'featured', label: 'Destacados' },
  { id: 'posts', label: 'Publicaciones' },
];

const fieldClass = 'h-9 w-full rounded border border-slate-300 bg-white px-2 text-sm text-slate-800 focus:border-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-800';
const labelClass = 'block text-[11px] font-bold uppercase text-slate-500';

const CopyActions = ({ onCopy, disabled = false }: { onCopy: (open: boolean) => void; disabled?: boolean }) => (
  <div className="flex flex-wrap gap-2">
    <Button type="button" size="sm" variant="secondary" onClick={() => onCopy(false)} disabled={disabled}>
      <Copy size={14} className="mr-1.5" aria-hidden="true" /> Copiar
    </Button>
    <Button type="button" size="sm" variant="secondary" onClick={() => onCopy(true)} disabled={disabled}>
      <ExternalLink size={14} className="mr-1.5" aria-hidden="true" /> Copiar y abrir
    </Button>
  </div>
);

const Counter = ({ value, limit }: { value: string; limit: number }) => (
  <span className={`text-xs ${value.length > limit ? 'font-bold text-amber-700' : 'text-slate-500'}`}>
    {value.length} / ayuda editorial {limit}
  </span>
);

const repeatedTerms = (text: string) => {
  const counts = new Map<string, number>();
  for (const word of text.toLocaleLowerCase('es').match(/[\p{L}\p{N}#+.]{5,}/gu) ?? []) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return Array.from(counts.entries()).filter(([, count]) => count >= 4).map(([word]) => word);
};

const replaceItem = <T extends { id: string }>(items: T[], next: T) => (
  items.map((item) => item.id === next.id ? next : item)
);

const moveItem = <T,>(items: T[], index: number, direction: -1 | 1) => {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) return items;
  const next = [...items];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next;
};

const HeadlineEditor = ({ profile, limit, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  limit: number;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (text: string, open: boolean) => void;
}) => {
  const repetitions = repeatedTerms(profile.headline.text);
  const generic = /^(desarrollador|developer|profesional|estudiante)$/i.test(profile.headline.text.trim());
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Nombre" value={profile.name} onChange={(event) => onChange({ ...profile, name: event.target.value })} />
        <Input label="Ubicación" value={profile.location} onChange={(event) => onChange({ ...profile, location: event.target.value })} />
      </div>
      <Textarea
        id="linkedin-headline"
        label="Titular"
        rows={3}
        value={profile.headline.text}
        onChange={(event) => onChange({ ...profile, headline: { ...profile.headline, text: event.target.value } })}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Counter value={profile.headline.text} limit={limit} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange({ ...profile, headline: { ...profile.headline, text: profile.headline.originalProposal } })}
            disabled={!profile.headline.originalProposal}
          >
            <RotateCcw size={14} className="mr-1.5" aria-hidden="true" /> Restaurar propuesta
          </Button>
          <CopyActions onCopy={(open) => onCopy(profile.headline.text, open)} disabled={!profile.headline.text.trim()} />
        </div>
      </div>
      {(repetitions.length > 0 || generic) && (
        <div className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          {generic && <p>El titular es demasiado genérico para distinguir el objetivo.</p>}
          {repetitions.length > 0 && <p>Repetición elevada: {repetitions.join(', ')}.</p>}
        </div>
      )}
      {profile.headline.variants.length > 0 && (
        <div>
          <h3 className={labelClass}>Variantes deterministas</h3>
          <div className="mt-2 space-y-2">
            {profile.headline.variants.map((variant) => (
              <button
                key={variant}
                type="button"
                onClick={() => onChange({ ...profile, headline: { ...profile.headline, text: variant } })}
                className="block w-full rounded border border-slate-200 bg-white px-3 py-2 text-left text-sm hover:border-slate-400"
              >{variant}</button>
            ))}
          </div>
        </div>
      )}
      <div className="border border-slate-200 bg-white p-3">
        <span className={labelClass}>Vista previa</span>
        <p className="mt-2 text-base font-semibold text-slate-900">{profile.headline.text || 'Sin titular'}</p>
      </div>
    </div>
  );
};

const AboutEditor = ({ profile, limit, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  limit: number;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (text: string, open: boolean) => void;
}) => {
  const repetitions = repeatedTerms(profile.about.text);
  const exaggerated = profile.about.text.match(/\b(experto|experta|amplia experiencia|dominio avanzado|referente)\b/gi) ?? [];
  return (
    <div className="space-y-4">
      <Textarea label="Versión principal" rows={12} value={profile.about.text} onChange={(event) => onChange({ ...profile, about: { ...profile.about, text: event.target.value } })} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Counter value={profile.about.text} limit={limit} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...profile, about: { ...profile.about, text: profile.about.originalProposal } })} disabled={!profile.about.originalProposal}>
            <RotateCcw size={14} className="mr-1.5" aria-hidden="true" /> Restaurar propuesta
          </Button>
          <CopyActions onCopy={(open) => onCopy(profile.about.text, open)} disabled={!profile.about.text.trim()} />
        </div>
      </div>
      <Textarea label="Versión breve" rows={5} value={profile.about.shortText} onChange={(event) => onChange({ ...profile, about: { ...profile.about, shortText: event.target.value } })} />
      {(repetitions.length > 0 || exaggerated.length > 0) && (
        <div className="border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          {repetitions.length > 0 && <p>Repetición elevada: {repetitions.join(', ')}.</p>}
          {exaggerated.length > 0 && <p>Revisar afirmaciones potencialmente exageradas: {Array.from(new Set(exaggerated)).join(', ')}.</p>}
        </div>
      )}
      <div className="border border-slate-200 bg-white p-3">
        <span className={labelClass}>Vista previa con saltos</span>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{profile.about.text || 'Sin contenido'}</p>
      </div>
    </div>
  );
};

const ExperienceEditor = ({ profile, mode, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  mode: 'current' | 'draft';
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (id: string, text: string, open: boolean) => void;
}) => {
  const add = () => onChange({
    ...profile,
    experience: [...profile.experience, {
      id: createLinkedInId('experience'), title: '', company: '', employmentType: '', location: '',
      startDate: '', endDate: '', current: false, description: '', proposedDescription: '', skillIds: [],
      evidenceIds: [], intentionalDifference: false,
    }],
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{profile.experience.length} experiencia(s)</p>
        <Button type="button" size="sm" onClick={add}><Plus size={14} className="mr-1.5" aria-hidden="true" /> Agregar</Button>
      </div>
      {profile.experience.map((item, index) => (
        <article key={item.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="min-w-0 truncate text-sm font-bold text-slate-900">{item.title || item.company || 'Nueva experiencia'}</h3>
            <Button type="button" size="sm" variant="ghost" aria-label="Eliminar experiencia" onClick={() => onChange({ ...profile, experience: profile.experience.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} aria-hidden="true" /></Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Cargo" value={item.title} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, title: event.target.value }) })} />
            <Input label="Empresa" value={item.company} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, company: event.target.value }) })} />
            <Input label="Tipo de empleo (opcional)" value={item.employmentType} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, employmentType: event.target.value }) })} />
            <Input label="Ubicación" value={item.location} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, location: event.target.value }) })} />
            <Input label="Inicio" value={item.startDate} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, startDate: event.target.value }) })} />
            <Input label="Finalización" value={item.endDate} disabled={item.current} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, endDate: event.target.value }) })} />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-700">
            <label><input type="checkbox" className="mr-2" checked={item.current} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, current: event.target.checked, endDate: event.target.checked ? '' : item.endDate }) })} />Empleo actual</label>
            <label><input type="checkbox" className="mr-2" checked={item.intentionalDifference} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, intentionalDifference: event.target.checked }) })} />Diferencia intencional</label>
          </div>
          <div className="mt-3 space-y-3">
            <Textarea label={mode === 'current' ? 'Descripción publicada declarada' : 'Descripción base'} rows={5} value={item.description} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, description: event.target.value }) })} />
            {mode === 'draft' && <Textarea label="Descripción propuesta" rows={6} value={item.proposedDescription} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, proposedDescription: event.target.value }) })} />}
            <Input label="Aptitudes relacionadas (IDs separados por coma)" value={item.skillIds.join(', ')} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, skillIds: event.target.value.split(',').map((value) => value.trim()).filter(Boolean) }) })} />
            <Input label="Evidencia (IDs separados por coma)" value={item.evidenceIds.join(', ')} onChange={(event) => onChange({ ...profile, experience: replaceItem(profile.experience, { ...item, evidenceIds: event.target.value.split(',').map((value) => value.trim()).filter(Boolean) }) })} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              <Button type="button" size="sm" variant="ghost" aria-label="Subir experiencia" disabled={index === 0} onClick={() => onChange({ ...profile, experience: moveItem(profile.experience, index, -1) })}><ChevronUp size={15} /></Button>
              <Button type="button" size="sm" variant="ghost" aria-label="Bajar experiencia" disabled={index === profile.experience.length - 1} onClick={() => onChange({ ...profile, experience: moveItem(profile.experience, index, 1) })}><ChevronDown size={15} /></Button>
            </div>
            <CopyActions onCopy={(open) => onCopy(item.id, profileTextForSection(profile, 'experience', item.id), open)} />
          </div>
        </article>
      ))}
    </div>
  );
};

const EducationEditor = ({ profile, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (id: string, text: string, open: boolean) => void;
}) => {
  const add = () => onChange({
    ...profile,
    education: [...profile.education, {
      id: createLinkedInId('education'), institution: '', degree: '', fieldOfStudy: '', startDate: '', endDate: '',
      status: 'not-specified', description: '', capstoneProject: '', activities: '', skillIds: [], evidenceIds: [],
      intentionalDifference: false,
    }],
  });
  const update = (item: LinkedInEducation) => onChange({ ...profile, education: replaceItem(profile.education, item) });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-xs text-slate-500">No se infiere graduación.</p><Button type="button" size="sm" onClick={add}><Plus size={14} className="mr-1.5" /> Agregar</Button></div>
      {profile.education.map((item, index) => (
        <article key={item.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">{item.degree || item.institution || 'Nueva formación'}</h3><Button type="button" size="sm" variant="ghost" aria-label="Eliminar formación" onClick={() => onChange({ ...profile, education: profile.education.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} /></Button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Institución" value={item.institution} onChange={(event) => update({ ...item, institution: event.target.value })} />
            <Input label="Título" value={item.degree} onChange={(event) => update({ ...item, degree: event.target.value })} />
            <Input label="Campo de estudio" value={item.fieldOfStudy} onChange={(event) => update({ ...item, fieldOfStudy: event.target.value })} />
            <label className={labelClass}>Estado<select className={`mt-1 ${fieldClass}`} value={item.status} onChange={(event) => update({ ...item, status: event.target.value as LinkedInEducation['status'] })}>
              <option value="not-specified">Sin especificar</option><option value="in-progress">En curso</option><option value="coursework-complete">Cursada completa</option><option value="final-pending">Evaluación final pendiente</option><option value="defense-pending">Presentación/defensa pendiente</option><option value="graduated">Graduado/a</option><option value="future">Continuidad futura</option>
            </select></label>
            <Input label="Inicio" value={item.startDate} onChange={(event) => update({ ...item, startDate: event.target.value })} />
            <Input label="Finalización" value={item.endDate} onChange={(event) => update({ ...item, endDate: event.target.value })} />
          </div>
          <div className="mt-3 space-y-3">
            <Textarea label="Descripción" rows={4} value={item.description} onChange={(event) => update({ ...item, description: event.target.value })} />
            <Input label="Proyecto integrador" value={item.capstoneProject} onChange={(event) => update({ ...item, capstoneProject: event.target.value })} />
            <Textarea label="Actividades" rows={3} value={item.activities} onChange={(event) => update({ ...item, activities: event.target.value })} />
            <Input label="Aptitudes asociadas (IDs)" value={item.skillIds.join(', ')} onChange={(event) => update({ ...item, skillIds: event.target.value.split(',').map((value) => value.trim()).filter(Boolean) })} />
            <label className="text-xs text-slate-700"><input type="checkbox" className="mr-2" checked={item.intentionalDifference} onChange={(event) => update({ ...item, intentionalDifference: event.target.checked })} />Diferencia intencional</label>
          </div>
          <div className="mt-3 flex justify-between"><div><Button type="button" size="sm" variant="ghost" disabled={index === 0} onClick={() => onChange({ ...profile, education: moveItem(profile.education, index, -1) })}><ChevronUp size={15} /></Button><Button type="button" size="sm" variant="ghost" disabled={index === profile.education.length - 1} onClick={() => onChange({ ...profile, education: moveItem(profile.education, index, 1) })}><ChevronDown size={15} /></Button></div><CopyActions onCopy={(open) => onCopy(item.id, profileTextForSection(profile, 'education', item.id), open)} /></div>
        </article>
      ))}
    </div>
  );
};

const ProjectEditor = ({ profile, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (id: string, text: string, open: boolean) => void;
}) => {
  const add = () => onChange({ ...profile, projects: [...profile.projects, {
    id: createLinkedInId('project'), name: '', status: '', role: '', context: '', shortDescription: '', description: '',
    technologies: [], responsibilities: [], results: [], url: '', date: '', evidenceIds: [], skillIds: [],
    featuredRecommended: false, order: profile.projects.length, kind: 'unspecified', intentionalDifference: false,
  }] });
  const update = (item: LinkedInProject) => onChange({ ...profile, projects: replaceItem(profile.projects, item) });
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Button type="button" size="sm" onClick={add}><Plus size={14} className="mr-1.5" /> Agregar proyecto</Button></div>
      {profile.projects.map((item, index) => (
        <article key={item.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">{item.name || 'Nuevo proyecto'}</h3><Button type="button" size="sm" variant="ghost" aria-label="Eliminar proyecto" onClick={() => onChange({ ...profile, projects: profile.projects.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} /></Button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Nombre" value={item.name} onChange={(event) => update({ ...item, name: event.target.value })} />
            <Input label="Estado" value={item.status} onChange={(event) => update({ ...item, status: event.target.value })} />
            <Input label="Rol" value={item.role} onChange={(event) => update({ ...item, role: event.target.value })} />
            <label className={labelClass}>Tipo<select className={`mt-1 ${fieldClass}`} value={item.kind} onChange={(event) => update({ ...item, kind: event.target.value as LinkedInProject['kind'] })}><option value="unspecified">Sin especificar</option><option value="individual">Individual</option><option value="collaborative">Colaborativo</option><option value="academic">Académico</option><option value="personal">Personal</option><option value="work">Laboral</option></select></label>
            <Input label="Contexto" value={item.context} onChange={(event) => update({ ...item, context: event.target.value })} />
            <Input label="Fecha" value={item.date} onChange={(event) => update({ ...item, date: event.target.value })} />
          </div>
          <div className="mt-3 space-y-3">
            <Textarea label="Descripción breve" rows={3} value={item.shortDescription} onChange={(event) => update({ ...item, shortDescription: event.target.value })} />
            <Textarea label="Descripción completa" rows={6} value={item.description} onChange={(event) => update({ ...item, description: event.target.value })} />
            <Input label="Tecnologías (separadas por coma)" value={item.technologies.join(', ')} onChange={(event) => update({ ...item, technologies: event.target.value.split(',').map((value) => value.trim()).filter(Boolean) })} />
            <Textarea label="Responsabilidades (una por línea)" value={item.responsibilities.join('\n')} onChange={(event) => update({ ...item, responsibilities: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} />
            <Textarea label="Resultados (uno por línea)" value={item.results.join('\n')} onChange={(event) => update({ ...item, results: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) })} />
            <Input label="URL" type="url" value={item.url} onChange={(event) => update({ ...item, url: event.target.value })} />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs"><label><input type="checkbox" className="mr-2" checked={item.featuredRecommended} onChange={(event) => update({ ...item, featuredRecommended: event.target.checked })} />Recomendar como destacado</label><label><input type="checkbox" className="mr-2" checked={item.intentionalDifference} onChange={(event) => update({ ...item, intentionalDifference: event.target.checked })} />Diferencia intencional</label></div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><div><Button type="button" size="sm" variant="ghost" disabled={index === 0} onClick={() => onChange({ ...profile, projects: moveItem(profile.projects, index, -1).map((entry, order) => ({ ...entry, order })) })}><ChevronUp size={15} /></Button><Button type="button" size="sm" variant="ghost" disabled={index === profile.projects.length - 1} onClick={() => onChange({ ...profile, projects: moveItem(profile.projects, index, 1).map((entry, order) => ({ ...entry, order })) })}><ChevronDown size={15} /></Button></div><div className="flex gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => onCopy(item.id, item.shortDescription, false)}><Copy size={14} className="mr-1.5" /> Copiar breve</Button><CopyActions onCopy={(open) => onCopy(item.id, profileTextForSection(profile, 'projects', item.id), open)} /></div></div>
        </article>
      ))}
    </div>
  );
};

const SkillsEditor = ({ profile, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (text: string, open: boolean) => void;
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const filtered = profile.skills.filter((item) => (
    (!search || item.name.toLocaleLowerCase('es').includes(search.toLocaleLowerCase('es')))
    && (category === 'all' || item.category === category)
  ));
  const update = (item: LinkedInSkill) => onChange({ ...profile, skills: replaceItem(profile.skills, item) });
  const selectedText = profile.skills.filter((item) => selected.has(item.id)).sort((a, b) => a.priority - b.priority).map((item) => item.name).join(', ');
  const visibleText = profile.skills.filter((item) => item.visible).sort((a, b) => a.priority - b.priority).map((item) => item.name).join(', ');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-52 flex-1"><span className="sr-only">Buscar aptitudes</span><Search size={15} className="absolute left-2.5 top-2.5 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar aptitudes" className={`${fieldClass} pl-8`} /></label>
        <label><span className="sr-only">Filtrar categoría</span><select value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass}><option value="all">Todas las categorías</option><option value="primary">Principales</option><option value="backend">Backend</option><option value="data">Datos</option><option value="frontend">Frontend</option><option value="tools">Herramientas</option><option value="infrastructure">Infraestructura</option><option value="corporate">Corporativas</option><option value="introductory">Introductorias</option><option value="hidden">No mostrar</option></select></label>
        <Button type="button" size="sm" onClick={() => onChange({ ...profile, skills: [...profile.skills, { id: createLinkedInId('skill'), name: '', category: 'primary', priority: profile.skills.length + 1, declaredLevel: '', evidenceIds: [], origin: 'Usuario', visible: true, projectIds: [], experienceIds: [], educationIds: [], updateStatus: 'pending' }] })}><Plus size={14} className="mr-1.5" /> Agregar</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-slate-400 bg-slate-100 px-3 py-2"><span className="text-xs font-semibold">Aptitudes prioritarias para revisar en LinkedIn: {profile.skills.filter((item) => item.visible && item.category === 'primary').length}</span><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" disabled={!visibleText} onClick={() => onCopy(visibleText, false)}><Copy size={14} className="mr-1.5" /> Copiar visibles</Button><CopyActions onCopy={(open) => onCopy(selectedText, open)} disabled={!selectedText} /></div></div>
      {filtered.map((item) => (
        <article key={item.id} className="grid gap-2 rounded-md border border-slate-200 bg-white p-3 sm:grid-cols-[auto_2fr_1fr_90px_auto] sm:items-end">
          <label className="pb-2"><span className="sr-only">Seleccionar {item.name}</span><input type="checkbox" checked={selected.has(item.id)} onChange={(event) => setSelected((current) => { const next = new Set(current); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next; })} /></label>
          <Input label="Aptitud" value={item.name} onChange={(event) => update({ ...item, name: event.target.value })} />
          <label className={labelClass}>Categoría<select className={`mt-1 ${fieldClass}`} value={item.category} onChange={(event) => update({ ...item, category: event.target.value as LinkedInSkill['category'], visible: event.target.value !== 'hidden' })}><option value="primary">Principal</option><option value="backend">Backend</option><option value="data">Datos</option><option value="frontend">Frontend</option><option value="tools">Herramientas</option><option value="infrastructure">Infraestructura</option><option value="corporate">Corporativa</option><option value="introductory">Introductoria</option><option value="hidden">No mostrar</option></select></label>
          <Input label="Prioridad" type="number" min={0} value={item.priority} onChange={(event) => update({ ...item, priority: Number(event.target.value) })} />
          <Button type="button" size="sm" variant="ghost" aria-label={`Eliminar ${item.name}`} onClick={() => onChange({ ...profile, skills: profile.skills.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} /></Button>
          <div className="sm:col-start-2"><Input label="Nivel declarado (opcional)" value={item.declaredLevel} onChange={(event) => update({ ...item, declaredLevel: event.target.value })} /></div>
          <div className="sm:col-span-2"><Input label="Origen / evidencia" value={item.origin} onChange={(event) => update({ ...item, origin: event.target.value })} /></div>
          <label className="pb-2 text-xs"><input type="checkbox" className="mr-2" checked={item.visible} onChange={(event) => update({ ...item, visible: event.target.checked })} />Visible</label>
        </article>
      ))}
    </div>
  );
};

const FeaturedEditor = ({ profile, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (id: string, text: string, open: boolean) => void;
}) => {
  const update = (item: LinkedInFeaturedItem) => onChange({ ...profile, featured: replaceItem(profile.featured, item) });
  return <div className="space-y-3">
    <div className="flex justify-end"><Button type="button" size="sm" onClick={() => onChange({ ...profile, featured: [...profile.featured, { id: createLinkedInId('featured'), title: '', description: '', url: '', type: 'project', order: profile.featured.length, evidenceIds: [], status: 'pending' }] })}><Plus size={14} className="mr-1.5" /> Agregar destacado</Button></div>
    {profile.featured.map((item, index) => <article key={item.id} className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-3 flex justify-between"><h3 className="text-sm font-bold">{item.title || 'Nuevo destacado'}</h3><Button type="button" size="sm" variant="ghost" aria-label="Eliminar destacado" onClick={() => onChange({ ...profile, featured: profile.featured.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} /></Button></div>
      <div className="grid gap-3 sm:grid-cols-2"><Input label="Título" value={item.title} onChange={(event) => update({ ...item, title: event.target.value })} /><label className={labelClass}>Tipo<select className={`mt-1 ${fieldClass}`} value={item.type} onChange={(event) => update({ ...item, type: event.target.value as LinkedInFeaturedItem['type'] })}><option value="project">Proyecto</option><option value="repository">Repositorio</option><option value="cv">CV</option><option value="portfolio">Portfolio</option><option value="post">Publicación</option><option value="documentation">Documentación</option><option value="demo">Demostración</option></select></label></div>
      <div className="mt-3 space-y-3"><Textarea label="Descripción" value={item.description} onChange={(event) => update({ ...item, description: event.target.value })} /><Input label="URL del recurso" type="url" value={item.url} onChange={(event) => update({ ...item, url: event.target.value })} /></div>
      <div className="mt-3 flex flex-wrap justify-between gap-2"><div><Button type="button" size="sm" variant="ghost" disabled={index === 0} onClick={() => onChange({ ...profile, featured: moveItem(profile.featured, index, -1).map((entry, order) => ({ ...entry, order })) })}><ChevronUp size={15} /></Button><Button type="button" size="sm" variant="ghost" disabled={index === profile.featured.length - 1} onClick={() => onChange({ ...profile, featured: moveItem(profile.featured, index, 1).map((entry, order) => ({ ...entry, order })) })}><ChevronDown size={15} /></Button></div><div className="flex gap-2"><Button type="button" size="sm" variant="secondary" disabled={!safeHttpUrl(item.url)} onClick={() => { const url = safeHttpUrl(item.url); if (url) window.open(url, '_blank', 'noopener,noreferrer'); }}><ExternalLink size={14} className="mr-1.5" /> Abrir recurso</Button><CopyActions onCopy={(open) => onCopy(item.id, profileTextForSection(profile, 'featured', item.id), open)} /></div></div>
    </article>)}
  </div>;
};

const PostsEditor = ({ profile, onChange, onCopy }: {
  profile: LinkedInProfileSnapshot;
  onChange: (profile: LinkedInProfileSnapshot) => void;
  onCopy: (id: string, text: string, open: boolean) => void;
}) => {
  const update = (item: LinkedInPostDraft) => onChange({ ...profile, posts: replaceItem(profile.posts, item) });
  const add = () => onChange({ ...profile, posts: [...profile.posts, { id: createLinkedInId('post'), type: 'learning', internalTitle: '', body: '', objective: '', audience: '', relatedProjectId: '', status: 'draft', plannedAt: '' }] });
  return <div className="space-y-3">
    <div className="flex justify-end"><Button type="button" size="sm" onClick={add}><Plus size={14} className="mr-1.5" /> Nuevo borrador</Button></div>
    {profile.posts.map((item) => <article key={item.id} className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-3 flex justify-between"><h3 className="text-sm font-bold">{item.internalTitle || 'Nueva publicación'}</h3><Button type="button" size="sm" variant="ghost" aria-label="Eliminar publicación" onClick={() => onChange({ ...profile, posts: profile.posts.filter((entry) => entry.id !== item.id) })}><Trash2 size={15} /></Button></div>
      <div className="grid gap-3 sm:grid-cols-2"><Input label="Título interno" value={item.internalTitle} onChange={(event) => update({ ...item, internalTitle: event.target.value })} /><label className={labelClass}>Tipo<select className={`mt-1 ${fieldClass}`} value={item.type} onChange={(event) => update({ ...item, type: event.target.value as LinkedInPostDraft['type'] })}><option value="project-presentation">Presentación de proyecto</option><option value="progress-update">Actualización de avance</option><option value="technical-close">Cierre técnico</option><option value="learning">Aprendizaje</option><option value="job-search">Búsqueda laboral</option><option value="new-repository">Nuevo repositorio</option><option value="academic-completion">Finalización académica</option><option value="cv-builder-launch">Lanzamiento de CV Builder</option></select></label><Input label="Objetivo" value={item.objective} onChange={(event) => update({ ...item, objective: event.target.value })} /><Input label="Audiencia" value={item.audience} onChange={(event) => update({ ...item, audience: event.target.value })} /><Input label="Proyecto relacionado (ID)" value={item.relatedProjectId} onChange={(event) => update({ ...item, relatedProjectId: event.target.value })} /><Input label="Fecha prevista" type="date" value={item.plannedAt} onChange={(event) => update({ ...item, plannedAt: event.target.value })} /></div>
      <div className="mt-3"><Textarea label="Cuerpo" rows={10} value={item.body} onChange={(event) => update({ ...item, body: event.target.value })} /></div>
      <div className="mt-3 flex flex-wrap justify-between gap-2"><label className={labelClass}>Estado<select className={`mt-1 ${fieldClass}`} value={item.status} onChange={(event) => update({ ...item, status: event.target.value as LinkedInPostDraft['status'] })}><option value="draft">Borrador</option><option value="planned">Planificada</option><option value="archived">Archivada</option></select></label><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => onChange({ ...profile, posts: [...profile.posts, { ...item, id: createLinkedInId('post'), internalTitle: `${item.internalTitle} (copia)` }] })}>Duplicar</Button><CopyActions onCopy={(open) => onCopy(item.id, item.body, open)} disabled={!item.body.trim()} /></div></div>
    </article>)}
  </div>;
};

export const ProfileEditor = ({
  profile,
  mode,
  section,
  headlineLimit,
  aboutLimit,
  onSectionChange,
  onChange,
  onCopy,
  verification,
  unverifiedOnly = false,
}: ProfileEditorProps) => {
  const title = useMemo(() => sections.find((item) => item.id === section)?.label ?? 'Contenido', [section]);
  const displayedSections = unverifiedOnly && verification
    ? sections.filter((item) => verification[item.id as keyof LinkedInSnapshotVerification] !== 'verified')
    : sections;
  const copy = (sectionId: LinkedInSection, entityId: string, text: string, open: boolean) => onCopy(sectionId, entityId, text, open);
  return (
    <div className="grid min-h-0 gap-5 xl:grid-cols-[180px_minmax(0,1fr)]">
      <nav aria-label="Secciones del perfil" className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-2 xl:block xl:space-y-1 xl:overflow-visible xl:border-b-0 xl:border-r xl:pb-0 xl:pr-4">
        {displayedSections.map((item) => (
          <button key={item.id} type="button" onClick={() => onSectionChange(item.id)} className={`shrink-0 rounded px-3 py-2 text-left text-xs font-semibold xl:block xl:w-full ${section === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{item.label}</button>
        ))}
      </nav>
      <section className="min-w-0" aria-labelledby="linkedin-profile-section-title">
        <div className="mb-4"><h2 id="linkedin-profile-section-title" className="text-lg font-bold text-slate-900">{title}</h2><p className="mt-1 text-xs text-slate-500">Editando {mode === 'draft' ? 'borrador objetivo' : 'estado actual declarado'}.</p></div>
        {section === 'headline' && <HeadlineEditor profile={profile} limit={headlineLimit} onChange={onChange} onCopy={(text, open) => copy('headline', '', text, open)} />}
        {section === 'about' && <AboutEditor profile={profile} limit={aboutLimit} onChange={onChange} onCopy={(text, open) => copy('about', '', text, open)} />}
        {section === 'experience' && <ExperienceEditor profile={profile} mode={mode} onChange={onChange} onCopy={(id, text, open) => copy('experience', id, text, open)} />}
        {section === 'education' && <EducationEditor profile={profile} onChange={onChange} onCopy={(id, text, open) => copy('education', id, text, open)} />}
        {section === 'projects' && <ProjectEditor profile={profile} onChange={onChange} onCopy={(id, text, open) => copy('projects', id, text, open)} />}
        {section === 'skills' && <SkillsEditor profile={profile} onChange={onChange} onCopy={(text, open) => copy('skills', '', text, open)} />}
        {section === 'featured' && <FeaturedEditor profile={profile} onChange={onChange} onCopy={(id, text, open) => copy('featured', id, text, open)} />}
        {section === 'posts' && <PostsEditor profile={profile} onChange={onChange} onCopy={(id, text, open) => copy('posts', id, text, open)} />}
      </section>
    </div>
  );
};
