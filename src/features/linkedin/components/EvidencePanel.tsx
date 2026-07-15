import { useRef, useState, type ChangeEvent } from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { createLinkedInId, sanitizeEvidence } from '../model/schema';
import type { LinkedInEvidence } from '../model/types';

interface EvidencePanelProps {
  evidence: LinkedInEvidence[];
  onChange: (evidence: LinkedInEvidence[]) => void;
  onError: (message: string) => void;
}

const emptyEvidence = (): LinkedInEvidence => ({
  id: createLinkedInId('evidence'),
  type: 'user',
  label: '',
  description: '',
  source: '',
  reviewedAt: new Date().toISOString(),
  confidence: 'medium',
  notes: '',
});

export const EvidencePanel = ({ evidence, onChange, onError }: EvidencePanelProps) => {
  const [draft, setDraft] = useState(emptyEvidence);
  const fileRef = useRef<HTMLInputElement>(null);

  const add = () => {
    const sanitized = sanitizeEvidence([draft])[0];
    if (!sanitized) {
      onError('La evidencia necesita una etiqueta o descripción.');
      return;
    }
    onChange([...evidence, sanitized]);
    setDraft(emptyEvidence());
  };

  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const imported: LinkedInEvidence[] = [];
    for (const file of files) {
      if (file.size > 512_000) {
        onError(`${file.name} supera el límite de 500 KiB.`);
        continue;
      }
      try {
        const text = await file.text();
        if (file.name.toLowerCase().endsWith('.json')) {
          const value = JSON.parse(text) as unknown;
          const rawItems = Array.isArray(value) ? value : [value];
          imported.push(...sanitizeEvidence(rawItems));
        } else {
          imported.push(...sanitizeEvidence([{
            id: createLinkedInId('evidence'),
            type: 'file',
            label: file.name,
            description: text,
            source: `Archivo local: ${file.name}`,
            reviewedAt: new Date().toISOString(),
            confidence: 'medium',
            notes: 'Contenido importado manualmente; el archivo original no se almacena.',
          }]));
        }
      } catch {
        onError(`No se pudo importar ${file.name}.`);
      }
    }
    if (imported.length) onChange([...evidence, ...imported]);
  };

  return (
    <section aria-labelledby="evidence-title">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="evidence-title" className="text-base font-bold text-slate-900">Evidencia local</h2><p className="mt-1 text-xs text-slate-500">Pegá texto o cargá Markdown, TXT o JSON. No se explora el disco ni se guarda el archivo original.</p></div>
        <><input ref={fileRef} type="file" multiple accept=".md,.txt,.json,text/plain,text/markdown,application/json" className="hidden" onChange={importFiles} data-testid="linkedin-evidence-input" /><Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Upload size={14} className="mr-1.5" /> Importar evidencia</Button></>
      </div>
      <div className="border-l-2 border-slate-500 bg-slate-100 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Etiqueta" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} />
          <label className="block text-xs font-semibold uppercase text-slate-500">Tipo<select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as LinkedInEvidence['type'] })} className="mt-1.5 h-9 w-full rounded border border-slate-300 bg-white px-2 text-sm"><option value="user">Dato del usuario</option><option value="cv">CV</option><option value="project">Proyecto</option><option value="documentation">Documentación</option><option value="file">Archivo</option><option value="experience">Experiencia</option><option value="education">Educación</option></select></label>
          <label className="block text-xs font-semibold uppercase text-slate-500">Confianza<select value={draft.confidence} onChange={(event) => setDraft({ ...draft, confidence: event.target.value as LinkedInEvidence['confidence'] })} className="mt-1.5 h-9 w-full rounded border border-slate-300 bg-white px-2 text-sm"><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option></select></label>
        </div>
        <div className="mt-3"><Textarea label="Descripción / texto pegado" rows={5} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><Input label="Fuente" value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} /><Input label="Notas" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></div>
        <Button type="button" size="sm" className="mt-3" onClick={add}><Plus size={14} className="mr-1.5" /> Agregar evidencia</Button>
      </div>
      <div className="mt-4 space-y-2">
        {evidence.length === 0 && <p className="text-sm text-slate-500">Todavía no hay evidencia asociada.</p>}
        {evidence.map((item) => (
          <article key={item.id} className="flex items-start gap-3 rounded-md border border-slate-200 bg-white p-3">
            <FileText size={17} className="mt-0.5 text-slate-500" aria-hidden="true" />
            <div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 text-[11px] font-bold uppercase text-slate-500"><span>{item.type}</span><span>Confianza {item.confidence}</span></div><h3 className="mt-1 text-sm font-semibold">{item.label}</h3><p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap text-xs leading-5 text-slate-600">{item.description}</p><p className="mt-1 text-[11px] text-slate-400">{item.source}</p></div>
            <Button type="button" size="sm" variant="ghost" aria-label={`Eliminar evidencia ${item.label}`} onClick={() => onChange(evidence.filter((entry) => entry.id !== item.id))}><Trash2 size={15} /></Button>
          </article>
        ))}
      </div>
    </section>
  );
};
