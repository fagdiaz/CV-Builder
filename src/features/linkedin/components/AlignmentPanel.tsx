import { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import type { LinkedInAlignmentFinding } from '../model/types';
import { summarizeAlignment } from '../utils/alignment';

interface AlignmentPanelProps {
  findings: LinkedInAlignmentFinding[];
  onDismiss: (finding: LinkedInAlignmentFinding, reason: string) => void;
  onRestore: (finding: LinkedInAlignmentFinding) => void;
}

const severityIcon = {
  error: ShieldAlert,
  warning: AlertCircle,
  info: Info,
};

export const AlignmentPanel = ({ findings, onDismiss, onRestore }: AlignmentPanelProps) => {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const summary = summarizeAlignment(findings);
  return (
    <section aria-labelledby="alignment-title">
      <div className="mb-4">
        <h2 id="alignment-title" className="text-base font-bold text-slate-900">Alineación CV / LinkedIn</h2>
        <p className="mt-1 text-xs text-slate-500">Conteos transparentes; no se calcula un porcentaje ficticio.</p>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Errores', summary.errors, 'text-red-700'],
          ['Advertencias', summary.warnings, 'text-amber-700'],
          ['Información', summary.info, 'text-blue-700'],
          ['Ignorados', summary.dismissed, 'text-slate-600'],
        ].map(([label, value, color]) => (
          <div key={String(label)} className="border border-slate-200 bg-white p-3">
            <strong className={`block text-xl ${color}`}>{value}</strong>
            <span className="text-xs text-slate-500">{label}</span>
          </div>
        ))}
      </div>
      {findings.length === 0 ? (
        <p className="flex items-center gap-2 border-l-2 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 size={16} aria-hidden="true" /> Sin hallazgos con las reglas actuales.
        </p>
      ) : (
        <div className="space-y-3">
          {findings.map((finding) => {
            const Icon = severityIcon[finding.severity];
            const dismissed = finding.status === 'dismissed';
            return (
              <article key={finding.id} className={`rounded-md border p-3 ${dismissed ? 'border-slate-200 bg-slate-50 opacity-75' : 'border-slate-200 bg-white'}`}>
                <div className="flex items-start gap-2">
                  <Icon size={17} className={finding.severity === 'error' ? 'text-red-600' : finding.severity === 'warning' ? 'text-amber-600' : 'text-blue-600'} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold uppercase text-slate-500">
                      <span>{finding.severity}</span><span>{finding.section}</span>{dismissed && <span>Ignorado</span>}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{finding.description}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{finding.recommendation}</p>
                    {(finding.cvValue || finding.linkedInValue) && (
                      <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div><dt className="font-semibold text-slate-500">CV</dt><dd className="mt-1 whitespace-pre-wrap">{finding.cvValue || 'Sin valor'}</dd></div>
                        <div><dt className="font-semibold text-slate-500">LinkedIn</dt><dd className="mt-1 whitespace-pre-wrap">{finding.linkedInValue || 'Sin valor'}</dd></div>
                      </dl>
                    )}
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      {dismissed ? (
                        <Button type="button" size="sm" variant="secondary" onClick={() => onRestore(finding)}>Restaurar hallazgo</Button>
                      ) : (
                        <>
                          <label className="min-w-56 flex-1 text-xs font-semibold text-slate-600">
                            Motivo para ignorar
                            <input
                              value={reasons[finding.id] ?? ''}
                              onChange={(event) => setReasons((current) => ({ ...current, [finding.id]: event.target.value }))}
                              className="mt-1 h-8 w-full rounded border border-slate-300 px-2 font-normal"
                            />
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={!(reasons[finding.id] ?? '').trim()}
                            onClick={() => onDismiss(finding, reasons[finding.id])}
                          >
                            Ignorar como intencional
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
