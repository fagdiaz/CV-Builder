import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  downloadOpportunityFile,
  OPPORTUNITY_WORKSPACES_STORAGE_KEY,
  resetOpportunityStorage,
} from '../features/opportunities/services/storage';
import { Button } from './ui/Button';

export class OpportunityErrorBoundary extends Component<{ children: ReactNode; onReturnToCV: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Oportunidades se detuvo de forma recuperable.', error.message, info.componentStack); }
  downloadRecovery = () => {
    const raw = localStorage.getItem(OPPORTUNITY_WORKSPACES_STORAGE_KEY) ?? '[]';
    downloadOpportunityFile('opportunities-recovery.json', raw, 'application/json');
  };
  resetRadar = () => {
    if (!window.confirm('¿Restablecer solo Oportunidades? El CV, presets y LinkedIn no se modificarán.')) return;
    resetOpportunityStorage();
    window.location.reload();
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="flex h-full items-center justify-center p-6"><section className="max-w-lg border border-red-200 bg-white p-5"><h2 className="text-base font-bold text-slate-900">No se pudo mostrar Oportunidades</h2><p className="mt-2 text-sm text-slate-600">Los datos del CV, presets y LinkedIn no fueron modificados. Descargá los datos del Radar antes de restablecerlo si necesitás conservarlos.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={this.downloadRecovery}>Descargar recuperación</Button><Button type="button" variant="secondary" onClick={this.resetRadar}>Restablecer solo Oportunidades</Button><Button type="button" onClick={this.props.onReturnToCV}>Volver al CV</Button></div></section></div>;
  }
}
