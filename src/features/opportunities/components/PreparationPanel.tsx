import { useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileText, RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { AccentTheme, CVData } from '../../../types/resume';
import { buildPdfFilename } from '../../../utils/pdfNaming';
import { slugifyPresetId, type CVPreset } from '../../../utils/cvData';
import type { Opportunity, OpportunityApplicationPack, OpportunityWorkspace } from '../model/types';
import { compareOpportunityWithCV } from '../utils/matching';
import { createApplicationPack } from '../utils/applicationPack';
import { acceptCvChange, editCvChange, rejectCvChange, restoreOpportunityCvDraft } from '../utils/cvAdapter';
import { calculateOpportunityPriority } from '../utils/priority';
import { buildOpportunityMarkdown, buildOpportunityText } from '../utils/exports';
import { buildMailtoPreview, copyOpportunityText, openExternalOpportunityUrl } from '../services/clipboard';
import { downloadOpportunityFile } from '../services/storage';
import { updateOpportunityStatus } from '../model/workspace';

interface PreparationPanelProps {
  workspace: OpportunityWorkspace;
  opportunityId: string;
  currentCV: CVData;
  sourcePresetId: string;
  activeTheme: AccentTheme;
  onSave: (workspace: OpportunityWorkspace) => void;
  onSavePreset: (preset: CVPreset) => void;
  onBack: () => void;
  onMessage: (message: string) => void;
  hasCV: boolean;
  onGoToCV: () => void;
  onAppliedAndNext: (opportunity: Opportunity) => void;
}

export const PreparationPanel = ({ workspace, opportunityId, currentCV, sourcePresetId, activeTheme, onSave, onSavePreset, onBack, onMessage, hasCV, onGoToCV, onAppliedAndNext }: PreparationPanelProps) => {
  const opportunity = workspace.opportunities.find((item) => item.id === opportunityId);
  const findings = useMemo(() => opportunity ? compareOpportunityWithCV(opportunity, currentCV) : [], [opportunity, currentCV]);
  const [isExporting, setIsExporting] = useState(false);
  if (!opportunity) return <section className="p-6"><p className="text-sm text-slate-500">Seleccioná una oportunidad para preparar la postulación.</p></section>;
  const pack = opportunity.application.pack;
  const updateOpportunity = (next: Opportunity) => onSave({ ...workspace, opportunities: workspace.opportunities.map((item) => item.id === next.id ? next : item) });
  const updatePack = (nextPack: OpportunityApplicationPack) => updateOpportunity({ ...opportunity, application: { ...opportunity.application, status: 'preparing', pack: { ...nextPack, updatedAt: new Date().toISOString() } } });
  const prepare = () => {
    const nextPack = createApplicationPack(opportunity, currentCV, findings, sourcePresetId);
    const priorityResult = calculateOpportunityPriority(opportunity, findings, workspace.settings.priorityWeights);
    updateOpportunity({ ...updateOpportunityStatus(opportunity, 'preparing'), priorityResult, priority: priorityResult.level, application: { status: 'preparing', appliedAt: '', pack: nextPack } });
  };
  const exportPdf = async () => {
    if (!pack?.cvDraft) return;
    setIsExporting(true);
    try {
      const response = await fetch('/api/export-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: pack.cvDraft.adaptedCV, theme: activeTheme }) });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error('El exportador ATS no devolvió un PDF válido.');
      const url = URL.createObjectURL(await response.blob()); const anchor = document.createElement('a');
      const filename = buildPdfFilename(pack.cvDraft.adaptedCV.personalInfo.name, pack.cvDraft.adaptedCV.personalInfo.title);
      anchor.href = url; anchor.download = filename; anchor.rel = 'noopener'; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      updatePack({ ...pack, pdfFilename: filename, checklist: pack.checklist.map((step) => step.label === 'Generar PDF' ? { ...step, status: 'prepared' } : step) });
      onMessage(`PDF ATS generado y descargado: ${filename}`);
    } catch (error) { onMessage(error instanceof Error ? error.message : 'No se pudo generar el PDF.'); }
    finally { setIsExporting(false); }
  };
  const savePreset = () => {
    if (!pack?.cvDraft) return;
    const label = `${opportunity.title || 'Oportunidad'} - ${opportunity.company || 'Empresa'}`;
    onSavePreset({ version: 1, id: `opportunity-${slugifyPresetId(label)}-${opportunity.id.slice(0, 8)}`, label, data: structuredClone(pack.cvDraft.adaptedCV) });
    onMessage('La variante se guardó en las versiones privadas del navegador.');
  };
  const copyMessage = async (body: string) => {
    if (!await copyOpportunityText(body)) { onMessage('No se pudo copiar el texto.'); return; }
    if (pack) updatePack({ ...pack, checklist: pack.checklist.map((step) => step.label === 'Revisar mensaje' ? { ...step, status: 'copied' } : step) });
    onMessage('Texto copiado. Copiar no marca la postulación como enviada.');
  };
  const buildAppliedOpportunity = () => {
    const next = updateOpportunityStatus(opportunity, 'applied', 'Postulación marcada manualmente como enviada.');
    return { ...next, application: { ...next.application, status: 'applied' as const, appliedAt: new Date().toISOString(), pack: pack ? { ...pack, checklist: pack.checklist.map((step) => step.label === 'Marcar enviada' ? { ...step, status: 'sent' as const } : step) } : null } };
  };
  const confirmApplied = () => window.confirm('¿Confirmás que la postulación ya fue enviada? Esta acción no envía nada automáticamente.');
  const markApplied = () => {
    if (!confirmApplied()) return;
    updateOpportunity(buildAppliedOpportunity());
    onMessage('Postulación marcada como enviada de forma manual.');
  };
  const hasPendingChanges = Boolean(pack?.cvDraft?.changes.some((change) => change.status === 'proposed'));
  return <section className="p-4 md:p-6" aria-labelledby="prepare-opportunity-title" data-testid="opportunity-preparation">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><button type="button" onClick={onBack} className="mb-2 text-xs font-semibold text-teal-700 underline">Volver a la bandeja</button><h2 id="prepare-opportunity-title" className="text-base font-bold text-slate-900">Preparar postulación</h2><p className="text-xs text-slate-500">{opportunity.title || 'Cargo pendiente'} · {opportunity.company || 'Empresa pendiente'}</p></div>{!pack && hasCV && <Button type="button" onClick={prepare} data-testid="prepare-opportunity-pack"><FileText size={15} aria-hidden="true" /> Crear Application Pack</Button>}</div>
    {!hasCV && <div className="mt-4 flex flex-wrap items-center gap-3 border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" role="status"><strong>Primero cargá un CV desde el Editor.</strong><span>La oportunidad quedará guardada.</span><Button type="button" size="sm" variant="secondary" onClick={onGoToCV}>Ir al Editor de CV</Button></div>}
    <section className="mt-5"><h3 className="text-xs font-bold uppercase text-slate-500">Comparación con CV actual</h3><div className="mt-2 divide-y divide-slate-200 border-y border-slate-200">{findings.map((finding) => <div key={finding.id} className="grid gap-1 py-2 text-xs sm:grid-cols-[8rem_minmax(0,1fr)]"><strong className={finding.status === 'backed' ? 'text-emerald-700' : finding.status === 'not-backed' ? 'text-red-700' : 'text-amber-700'}>{finding.status}</strong><div><p className="font-semibold text-slate-800">{finding.requirement}</p><p className="text-slate-500">{finding.explanation}</p>{finding.evidence.map((evidence) => <p key={evidence.id} className="mt-1 border-l-2 border-slate-300 pl-2 text-slate-600">{evidence.source}: {evidence.label} · {evidence.excerpt}</p>)}</div></div>)}</div>{findings.length === 0 && <p className="mt-2 text-xs text-slate-500">No hay requisitos estructurados para comparar todavía.</p>}</section>
    {pack && <>
      <section className="mt-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-xs font-bold uppercase text-slate-500">Borrador de CV y diff</h3><p className="mt-1 text-[11px] text-slate-500">Origen: {currentCV.personalInfo.name} · {currentCV.personalInfo.title} | Oportunidad: {opportunity.title || 'Cargo pendiente'} · {opportunity.company || 'Empresa pendiente'}</p></div><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => pack.cvDraft && updatePack({ ...pack, cvDraft: restoreOpportunityCvDraft(pack.cvDraft) })}><RotateCcw size={14} aria-hidden="true" /> Restaurar</Button><Button type="button" size="sm" variant="secondary" onClick={savePreset} disabled={hasPendingChanges} data-testid="save-opportunity-preset">Guardar variante</Button><Button type="button" size="sm" onClick={exportPdf} disabled={isExporting || hasPendingChanges} data-testid="opportunity-export-pdf"><Download size={14} aria-hidden="true" /> {isExporting ? 'Generando…' : 'PDF ATS'}</Button></div></div>{hasPendingChanges && <p className="mt-2 text-xs font-semibold text-amber-700">Revisá cada cambio propuesto antes de guardar o exportar la variante.</p>}<div className="mt-2 divide-y divide-slate-200 border-y border-slate-200">{pack.cvDraft?.changes.map((change) => <div key={change.id} className="py-3 text-xs"><div className="flex flex-wrap items-start justify-between gap-3"><div><strong className="text-slate-900">{change.field}</strong><p className="mt-1 text-slate-500"><b>Requisito:</b> {change.requirement}</p><p className="mt-1 text-slate-500">{change.reason}</p></div><div className="flex gap-3"><button type="button" onClick={() => updatePack({ ...pack, cvDraft: pack.cvDraft ? acceptCvChange(pack.cvDraft, change.id) : null })} className="font-semibold text-emerald-700 underline">Aceptar</button><button type="button" onClick={() => { if (!pack.cvDraft) return; const edited = window.prompt('Editá el valor propuesto. En listas solo se conservarán elementos ya existentes en el CV:', change.after); if (edited !== null) updatePack({ ...pack, cvDraft: editCvChange(pack.cvDraft, change.id, edited) }); }} className="font-semibold text-slate-700 underline">Editar</button><button type="button" onClick={() => updatePack({ ...pack, cvDraft: pack.cvDraft ? rejectCvChange(pack.cvDraft, change.id) : null })} className="font-semibold text-red-700 underline">Rechazar</button></div></div><div className="mt-2 grid gap-2 sm:grid-cols-2"><p className="border-l-2 border-red-300 pl-2 text-slate-600"><b>Antes:</b> {change.before}</p><p className="border-l-2 border-emerald-400 pl-2 text-slate-600"><b>Después:</b> {change.after}</p></div><p className="mt-2 text-slate-500"><b>Evidencia:</b> {change.evidence}</p><p className="mt-1 font-semibold uppercase text-slate-400">{change.status}</p></div>)}</div>{pack.cvDraft?.changes.length === 0 && <p className="mt-2 text-xs text-slate-500">No se encontraron adaptaciones seguras para aplicar.</p>}</section>
      <section className="mt-6"><h3 className="text-xs font-bold uppercase text-slate-500">Mensajes editables</h3><div className="mt-2 space-y-4">{pack.messages.map((message) => <article key={message.id} className="border-t border-slate-300 pt-3"><div className="mb-2 flex items-center justify-between"><strong className="text-sm text-slate-800">{message.subject || message.kind}</strong><div className="flex gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => copyMessage(message.body)}><Copy size={14} aria-hidden="true" /> Copiar</Button>{message.kind === 'email' && opportunity.contact.email && <Button type="button" size="sm" variant="secondary" onClick={() => { const mailto = buildMailtoPreview(opportunity.contact.email, message.subject, message.body); if (mailto) window.location.href = mailto; }}><ExternalLink size={14} aria-hidden="true" /> Abrir correo</Button>}</div></div>{message.subject && <input value={message.subject} onChange={(event) => updatePack({ ...pack, messages: pack.messages.map((item) => item.id === message.id ? { ...item, subject: event.target.value, updatedAt: new Date().toISOString() } : item) })} className="mb-2 h-9 w-full border border-slate-300 px-2 text-xs" />}<textarea value={message.body} onChange={(event) => updatePack({ ...pack, messages: pack.messages.map((item) => item.id === message.id ? { ...item, body: event.target.value, updatedAt: new Date().toISOString() } : item) })} rows={message.kind === 'form' || message.kind === 'interview' ? 10 : 5} className="w-full border border-slate-300 p-2 text-xs leading-5" /></article>)}</div></section>
      <section className="mt-6"><h3 className="text-xs font-bold uppercase text-slate-500">Checklist</h3><div className="mt-2 divide-y divide-slate-200 border-y border-slate-200">{pack.checklist.map((step) => <label key={step.id} className="flex items-center gap-3 py-2 text-xs"><input type="checkbox" checked={step.status === 'reviewed' || step.status === 'prepared' || step.status === 'ready' || step.status === 'sent'} onChange={(event) => updatePack({ ...pack, checklist: pack.checklist.map((item) => item.id === step.id ? { ...item, status: event.target.checked ? 'reviewed' : 'pending' } : item) })} /><span className="flex-1">{step.label}</span><span className="uppercase text-slate-400">{step.status}</span></label>)}</div></section>
      <div className="mt-6 flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={() => downloadOpportunityFile(`${opportunity.id}.json`, JSON.stringify({ opportunity, pack }, null, 2), 'application/json')}><Download size={14} aria-hidden="true" /> JSON</Button><Button type="button" variant="secondary" onClick={() => downloadOpportunityFile(`${opportunity.id}.md`, buildOpportunityMarkdown(opportunity, pack), 'text/markdown;charset=utf-8')}>Markdown</Button><Button type="button" variant="secondary" onClick={() => downloadOpportunityFile(`${opportunity.id}.txt`, buildOpportunityText(opportunity, pack), 'text/plain;charset=utf-8')}>Texto</Button>{(opportunity.applicationUrl || opportunity.sourceUrl) && <Button type="button" variant="secondary" onClick={() => { if (!openExternalOpportunityUrl(opportunity.applicationUrl || opportunity.sourceUrl)) onMessage('La URL no es HTTPS válida o el navegador bloqueó la apertura.'); else onMessage('Enlace abierto. Abrir una URL no marca la postulación como enviada.'); }}><ExternalLink size={14} aria-hidden="true" /> Abrir postulación</Button>}<Button type="button" onClick={markApplied} data-testid="mark-opportunity-applied"><Check size={14} aria-hidden="true" /> Marcar enviada</Button><Button type="button" variant="secondary" onClick={() => { if (!confirmApplied()) return; onAppliedAndNext(buildAppliedOpportunity()); }} data-testid="apply-and-next">Aplicada y siguiente</Button></div>
    </>}
  </section>;
};
