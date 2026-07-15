import { useRef, useState, type ChangeEvent } from 'react';
import { ClipboardPaste, FileUp, Plus, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import type { Opportunity, OpportunityWorkspace } from '../model/types';
import { parseOpportunityImport, splitCaptureBlocks } from '../utils/capture';
import { findDuplicate, mergeOpportunities } from '../utils/duplicates';
import { extractOpportunity, type OpportunityCaptureInput } from '../utils/extractor';
import { readClipboardText } from '../services/clipboard';
import { refreshOpportunityPriority } from '../model/workspace';

interface CapturePanelProps {
  workspace: OpportunityWorkspace;
  onSave: (workspace: OpportunityWorkspace) => void;
  onClose: () => void;
  onSelect: (id: string) => void;
  onMessage: (message: string) => void;
}

const emptyForm: OpportunityCaptureInput = { text: '', url: '', author: '', date: '', company: '', notes: '', source: 'linkedin-post' };

export const CapturePanel = ({ workspace, onSave, onClose, onSelect, onMessage }: CapturePanelProps) => {
  const [form, setForm] = useState(emptyForm);
  const [preview, setPreview] = useState<Opportunity[]>([]);
  const [decisions, setDecisions] = useState<Record<string, 'keep' | 'merge' | 'discard'>>({});
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const buildPreview = (inputs: OpportunityCaptureInput[]) => {
    const extracted = inputs.slice(0, 100).map((input) => refreshOpportunityPriority(extractOpportunity(input)));
    setPreview(extracted);
    setDecisions(Object.fromEntries(extracted.map((item) => [item.id, 'keep'])));
    setError('');
  };

  const previewForm = () => {
    const blocks = splitCaptureBlocks(form.text, workspace.settings.captureDelimiter);
    if (blocks.length === 0 && !form.url) { setError('Pegá el texto de al menos una publicación.'); return; }
    buildPreview((blocks.length ? blocks : ['']).map((text) => ({ ...form, text })));
  };

  const paste = async () => {
    try { const clipboardText = await readClipboardText(); setForm((current) => ({ ...current, text: clipboardText })); setError(''); }
    catch (clipboardError) { setError(clipboardError instanceof Error ? clipboardError.message : 'No se pudo leer el portapapeles.'); }
  };

  const importFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 20);
    event.target.value = '';
    try {
      const items: OpportunityCaptureInput[] = [];
      for (const file of files) {
        const batch = parseOpportunityImport(file.name, await file.text(), workspace.settings.captureDelimiter);
        items.push(...batch.items.map((item) => ({ text: item.originalText, url: item.sourceUrl, author: item.authorName, date: item.publishedAt, company: item.company, notes: item.notes, source: file.name.toLocaleLowerCase('es').endsWith('.eml') ? 'email' as const : 'other' as const })));
      }
      buildPreview(items);
    } catch (importError) { setError(importError instanceof Error ? importError.message : 'No se pudo importar el archivo.'); }
  };

  const confirm = () => {
    let opportunities = [...workspace.opportunities];
    let lastId = '';
    let savedCount = 0;
    let mergedCount = 0;
    let discardedCount = 0;
    for (const item of preview) {
      const duplicate = findDuplicate(item, opportunities);
      const decision = decisions[item.id] ?? 'keep';
      if (duplicate && decision === 'discard') { discardedCount += 1; continue; }
      if (duplicate && decision === 'merge') {
        opportunities = opportunities.map((current) => current.id === duplicate.duplicateId ? mergeOpportunities(current, item) : current);
        lastId = duplicate.duplicateId; mergedCount += 1;
      } else {
        const next = duplicate ? { ...item, duplicateOf: duplicate.duplicateId, status: 'needs-review' as const } : item;
        opportunities = [next, ...opportunities]; lastId = next.id; savedCount += 1;
      }
    }
    onSave({ ...workspace, opportunities, updatedAt: new Date().toISOString() });
    if (lastId) onSelect(lastId);
    onMessage(`Captura procesada: ${savedCount} guardada(s), ${mergedCount} fusionada(s), ${discardedCount} descartada(s). Revisá los campos extraídos antes de preparar la postulación.`);
    setPreview([]); setForm(emptyForm); onClose();
  };

  return (
    <section className="border-b border-slate-300 bg-white p-4 md:p-5" aria-labelledby="capture-title" data-testid="opportunity-capture-panel">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><h2 id="capture-title" className="text-sm font-bold text-slate-900">Agregar publicaciones</h2><p className="text-xs text-slate-500">Captura manual. Nada se descarga ni se envía.</p></div>
        <Button type="button" variant="secondary" size="sm" onClick={onClose} title="Cerrar"><X size={15} aria-hidden="true" /> Cerrar</Button>
      </div>
      {preview.length === 0 ? <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <label className="block"><span className="mb-1 block text-xs font-bold text-slate-700">Texto o lote *</span><Textarea value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} rows={9} placeholder={`Pegá una o más publicaciones. Separador: ${workspace.settings.captureDelimiter}`} data-testid="opportunity-capture-text" /></label>
        <div className="grid content-start gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <label><span className="mb-1 block text-xs font-bold text-slate-700">URL</span><Input value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://..." /></label>
          <label><span className="mb-1 block text-xs font-bold text-slate-700">Autor</span><Input value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} /></label>
          <label><span className="mb-1 block text-xs font-bold text-slate-700">Fecha publicada</span><Input value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} placeholder="hace 2 días" /></label>
          <label><span className="mb-1 block text-xs font-bold text-slate-700">Empresa</span><Input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} /></label>
          <label className="sm:col-span-2 lg:col-span-1"><span className="mb-1 block text-xs font-bold text-slate-700">Notas</span><Textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} rows={3} /></label>
        </div>
        <div className="flex flex-wrap gap-2 lg:col-span-2">
          <Button type="button" onClick={previewForm} data-testid="opportunity-preview-capture"><Plus size={15} aria-hidden="true" /> Revisar captura</Button>
          <Button type="button" variant="secondary" onClick={paste}><ClipboardPaste size={15} aria-hidden="true" /> Pegar desde el portapapeles</Button>
          <input ref={fileRef} type="file" multiple accept=".txt,.md,.json,.csv,.eml,text/plain,text/markdown,application/json,text/csv,message/rfc822" className="hidden" onChange={importFiles} data-testid="opportunity-import-posts" />
          <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}><FileUp size={15} aria-hidden="true" /> Importar archivos</Button>
        </div>
      </div> : <div className="space-y-3">
        <p className="text-xs font-semibold text-slate-700">Revisá {preview.length} captura(s) antes de guardar.</p>
        {preview.map((item) => {
          const duplicate = findDuplicate(item, workspace.opportunities);
          return <article key={item.id} className="border border-slate-200 bg-slate-50 p-3" data-testid="opportunity-capture-preview">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold text-slate-900">{item.title || 'Cargo pendiente'}</h3><p className="text-xs text-slate-600">{item.company || 'Empresa pendiente'} · {item.dateInfo.recency}</p></div><span className="border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold uppercase text-slate-600">{item.technologies.length} tecnologías</span></div>
            <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-slate-700">{item.originalText || 'No se puede leer esta publicación automáticamente. Copiá también su texto para analizarla.'}</p>
            {duplicate && <div className="mt-2 border-l-2 border-amber-500 pl-3 text-xs text-amber-900"><p className="font-bold">Posible duplicado</p><p>{duplicate.reasons.join(' ')}</p><select value={decisions[item.id]} onChange={(event) => setDecisions({ ...decisions, [item.id]: event.target.value as 'keep' | 'merge' | 'discard' })} className="mt-2 h-8 border border-amber-300 bg-white px-2"><option value="keep">Conservar ambos</option><option value="merge">Fusionar con existente</option><option value="discard">Descartar nuevo</option></select></div>}
          </article>;
        })}
        <div className="flex gap-2"><Button type="button" onClick={confirm} data-testid="opportunity-confirm-capture">Confirmar y guardar</Button><Button type="button" variant="secondary" onClick={() => setPreview([])}>Volver a editar</Button></div>
      </div>}
      {error && <p className="mt-3 text-xs font-semibold text-red-700" role="alert">{error}</p>}
    </section>
  );
};
