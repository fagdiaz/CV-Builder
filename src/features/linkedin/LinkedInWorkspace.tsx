import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  CopyPlus,
  Download,
  ExternalLink,
  FileDiff,
  FileText,
  FolderOpen,
  History,
  Import,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { CVData } from '../../types/resume';
import { hasCVContent, parsePreset, type CVPreset } from '../../utils/cvData';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AlignmentPanel } from './components/AlignmentPanel';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DiffPanel } from './components/DiffPanel';
import { EvidencePanel } from './components/EvidencePanel';
import { GuidedUpdater } from './components/GuidedUpdater';
import { HistoryPanel } from './components/HistoryPanel';
import { ImportConflictDialog } from './components/ImportConflictDialog';
import { ProfileEditor } from './components/ProfileEditor';
import { useLinkedInWorkspaces } from './hooks/useLinkedInWorkspaces';
import {
  linkedInProfileUrlWarning,
  linkedInProfileHasContent,
  parseLinkedInWorkspaceList,
  profileSectionHasContent,
  safeLinkedInProfileUrl,
  sanitizeLinkedInWorkspace,
} from './model/schema';
import type {
  LinkedInAlignmentFinding,
  LinkedInProfileSnapshot,
  LinkedInProfileSection,
  LinkedInSection,
  LinkedInStepStatus,
  LinkedInUpdateStep,
  LinkedInWorkspace,
} from './model/types';
import {
  appendWorkspaceHistory,
  copyImportedLinkedInWorkspace,
  duplicateLinkedInWorkspace,
  takeAppliedDraftAsCurrent,
  updateWorkspaceStep,
  workspaceProgress,
} from './model/workspace';
import { copyLinkedInText, openLinkedInProfile } from './services/clipboard';
import { downloadLocalFile } from './services/storage';
import { auditLinkedInAlignment } from './utils/alignment';
import { adaptCVToLinkedInDraft, buildUpdateSteps, createWorkspaceFromCV, profileTextForSection } from './utils/cvAdapter';
import { compareLinkedInProfiles } from './utils/diff';
import {
  buildLinkedInBackup,
  buildCompactLinkedInBackup,
  buildLinkedInChecklist,
  buildLinkedInMarkdown,
  buildLinkedInPlainText,
  workspaceFilename,
} from './utils/exports';

interface LinkedInWorkspaceViewProps {
  currentCV: CVData;
  presets: CVPreset[];
  selectedPresetId: string;
}

type WorkspaceView = 'profile' | 'diff' | 'alignment' | 'wizard' | 'evidence' | 'history';

interface DialogState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

interface PendingImport {
  workspaces: LinkedInWorkspace[];
  conflictIds: Set<string>;
}

const workspaceViews: { id: WorkspaceView; label: string; icon: typeof UserRound }[] = [
  { id: 'profile', label: 'Contenido', icon: UserRound },
  { id: 'diff', label: 'Diferencias', icon: FileDiff },
  { id: 'alignment', label: 'Alineación', icon: ShieldCheck },
  { id: 'wizard', label: 'Actualizar LinkedIn', icon: ClipboardList },
  { id: 'evidence', label: 'Evidencia', icon: FolderOpen },
  { id: 'history', label: 'Historial', icon: History },
];

const creationSummary = (workspace: LinkedInWorkspace) => [
  `${workspace.draft.experience.length} experiencia(s)`,
  `${workspace.draft.education.length} formación(es)`,
  `${workspace.draft.projects.length} proyecto(s)`,
  `${workspace.draft.skills.length} aptitud(es)`,
  `${workspace.draft.featured.length} destacado(s)`,
].join(', ');

const mergeSteps = (current: LinkedInUpdateStep[], profile: LinkedInProfileSnapshot) => {
  const existing = new Map(current.map((step) => [step.id, step]));
  return buildUpdateSteps(profile).map((generated) => {
    const previous = existing.get(generated.id);
    return previous ? { ...generated, ...previous, label: generated.label } : generated;
  });
};

export const LinkedInWorkspaceView = ({ currentCV, presets, selectedPresetId }: LinkedInWorkspaceViewProps) => {
  const store = useLinkedInWorkspaces();
  const setPreferences = store.setPreferences;
  const [view, setView] = useState<WorkspaceView>(store.preferences.lastView);
  const [editorMode, setEditorMode] = useState<'current' | 'draft'>('draft');
  const [section, setSection] = useState<LinkedInSection>(store.preferences.lastSection === 'alignment' ? 'headline' : store.preferences.lastSection);
  const [unverifiedOnly, setUnverifiedOnly] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [showCreation, setShowCreation] = useState(false);
  const [sourceId, setSourceId] = useState(selectedPresetId || 'current');
  const [newLabel, setNewLabel] = useState('Perfil LinkedIn');
  const [newTargetRole, setNewTargetRole] = useState(currentCV.personalInfo.title);
  const [newProfileUrl, setNewProfileUrl] = useState('');
  const [profileUrlInput, setProfileUrlInput] = useState('');
  const [currentInitialization, setCurrentInitialization] = useState<'empty' | 'provisional'>('empty');
  const importRef = useRef<HTMLInputElement>(null);
  const active = store.activeWorkspace;
  const compactMode = Boolean(active && store.preferences.compactNavigation);
  const activeWorkspaceId = active?.id ?? '';
  const activeSourcePresetId = active?.sourcePresetId ?? '';

  const sourcePreset = presets.find((preset) => preset.id === sourceId);
  const sourceCV = sourceId === 'current' || !sourcePreset ? currentCV : sourcePreset.data;
  const sourceLabel = sourcePreset?.label ?? 'CV actual';
  const activeSourcePreset = presets.find((preset) => preset.id === active?.sourcePresetId);
  const alignmentSourceCV = activeSourcePreset?.data ?? currentCV;

  useEffect(() => {
    if (activeWorkspaceId) setSourceId(activeSourcePresetId || 'current');
  }, [activeSourcePresetId, activeWorkspaceId]);

  useEffect(() => {
    if (activeWorkspaceId || !selectedPresetId || !presets.some((preset) => preset.id === selectedPresetId)) return;
    const selected = presets.find((preset) => preset.id === selectedPresetId);
    setSourceId(selectedPresetId);
    if (selected?.data.personalInfo.title) setNewTargetRole(selected.data.personalInfo.title);
  }, [activeWorkspaceId, presets, selectedPresetId]);

  useEffect(() => {
    setProfileUrlInput(active?.profileUrl ?? '');
  }, [active?.profileUrl, activeWorkspaceId]);

  const previewWorkspace = useMemo(() => {
    if (!newLabel.trim() || !hasCVContent(sourceCV)) return null;
    return createWorkspaceFromCV(sourceCV, {
      label: newLabel,
      targetRole: newTargetRole,
      profileUrl: newProfileUrl,
      sourcePresetId: sourceId === 'current' ? '' : sourceId,
      currentInitialization,
    });
  }, [currentInitialization, newLabel, newProfileUrl, newTargetRole, sourceCV, sourceId]);

  const changes = useMemo(
    () => active ? compareLinkedInProfiles(active.current, active.draft) : [],
    [active],
  );
  const findings = useMemo(
    () => active ? auditLinkedInAlignment(alignmentSourceCV, active) : [],
    [active, alignmentSourceCV],
  );
  const progress = active ? workspaceProgress(active) : null;
  const activeHasDraft = Boolean(active && linkedInProfileHasContent(active.draft));
  const backupRecommended = Boolean(active && (
    !active.lastBackupAt
    || Date.now() - Date.parse(active.lastBackupAt) > 7 * 24 * 60 * 60 * 1_000
    || (progress?.pending === 0 && active.lastBackupAt < active.updatedAt)
  ));

  useEffect(() => {
    setPreferences({ lastView: view, lastSection: section });
  }, [section, setPreferences, view]);

  const notify = (message: string) => {
    setFeedback(message);
    window.setTimeout(() => setFeedback((current) => current === message ? '' : current), 4_000);
  };

  const updateActive = (workspace: LinkedInWorkspace) => store.upsertWorkspace(workspace);

  const finishWorkspaceCreation = (workspace: LinkedInWorkspace) => {
    if (!store.createWorkspace(workspace)) return;
    setShowCreation(false);
    setView('profile');
    setEditorMode('draft');
    setSection('headline');
    notify('Workspace creado y guardado localmente. Se recomienda exportar un backup ahora.');
  };

  const confirmWorkspaceCreation = (workspace: LinkedInWorkspace, cvLabel: string) => {
    setActionError('');
    setDialog({
      title: 'Crear workspace desde el CV',
      description: `Fuente: ${cvLabel}. Objetivo: ${workspace.targetRole || 'sin especificar'}. Se preparará “${workspace.label}” con ${creationSummary(workspace)}. El snapshot comenzará ${currentInitialization === 'provisional' ? 'como base provisional no verificada' : 'vacío'} y el CV no será modificado.`,
      confirmLabel: 'Crear workspace',
      onConfirm: () => finishWorkspaceCreation(workspace),
    });
  };

  const requestCreate = () => {
    if (!hasCVContent(sourceCV)) {
      setActionError('No hay un CV cargado. Volvé al Editor, cargá una variante y luego creá el workspace.');
      return;
    }
    if (!previewWorkspace) {
      setActionError('Completá un nombre para el workspace.');
      return;
    }
    if (newProfileUrl.trim() && !safeLinkedInProfileUrl(newProfileUrl)) {
      setActionError('La URL debe ser HTTPS y pertenecer a linkedin.com.');
      return;
    }
    confirmWorkspaceCreation(previewWorkspace, sourceLabel);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    const imported: LinkedInWorkspace[] = [];
    const importedPresets: { fileName: string; preset: CVPreset }[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        if (file.size > 2 * 1024 * 1024) throw new Error('supera 2 MiB');
        const parsed = JSON.parse(await file.text()) as unknown;
        const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed as Record<string, unknown>
          : {};
        if ('data' in record || 'personalInfo' in record) {
          importedPresets.push({ fileName: file.name, preset: parsePreset(parsed, file.name.replace(/\.json$/iu, '')) });
        } else {
          imported.push(...parseLinkedInWorkspaceList(parsed));
        }
      } catch (error) {
        errors.push(`${file.name}: ${error instanceof Error ? error.message : 'archivo inválido'}`);
      }
    }
    const importedIds = new Set<string>();
    for (const workspace of imported) {
      if (importedIds.has(workspace.id)) errors.push(`ID repetido entre archivos: ${workspace.id}.`);
      importedIds.add(workspace.id);
    }
    if (errors.length) {
      setActionError(`No se importó ningún workspace. ${errors.join(' ')}`);
      return;
    }
    if (importedPresets.length > 0) {
      if (importedPresets.length !== 1 || imported.length > 0 || files.length !== 1) {
        setActionError('Importá un único preset de CV por vez. No se modificó ningún workspace.');
        return;
      }
      const { fileName, preset } = importedPresets[0];
      const workspace = createWorkspaceFromCV(preset.data, {
        label: preset.label,
        targetRole: preset.data.personalInfo.title,
        profileUrl: '',
        currentInitialization,
      });
      setActionError('');
      setDialog({
        title: 'Este archivo es un preset de CV, no un workspace LinkedIn',
        description: `${fileName} fue reconocido como el CV “${preset.label}”. ¿Querés cargarlo como fuente y crear un workspace desde este CV? Se prepararán ${creationSummary(workspace)} con snapshot ${currentInitialization === 'provisional' ? 'provisional' : 'vacío'}. El CV activo no será modificado.`,
        confirmLabel: 'Crear workspace desde este CV',
        onConfirm: () => finishWorkspaceCreation(workspace),
      });
      return;
    }
    if (imported.length === 0) {
      setActionError('El archivo no contiene un workspace o backup LinkedIn válido.');
      return;
    }
    const existingIds = new Set(store.workspaces.map((workspace) => workspace.id));
    const conflictIds = new Set(imported.filter((workspace) => existingIds.has(workspace.id)).map((workspace) => workspace.id));
    if (conflictIds.size > 0) {
      setPendingImport({ workspaces: imported, conflictIds });
      setActionError('');
      return;
    }
    if (store.importWorkspaces(imported)) {
      notify(`${imported.length} workspace(s) importado(s).`);
      setActionError('');
    }
  };

  const finishConflictingImport = (decision: 'replace' | 'copy' | 'skip') => {
    if (!pendingImport) return;
    const selected = decision === 'replace'
      ? pendingImport.workspaces
      : decision === 'copy'
        ? pendingImport.workspaces.map((workspace) => pendingImport.conflictIds.has(workspace.id) ? copyImportedLinkedInWorkspace(workspace) : workspace)
        : pendingImport.workspaces.filter((workspace) => !pendingImport.conflictIds.has(workspace.id));
    if (selected.length === 0) {
      setPendingImport(null);
      notify('No se importaron workspaces existentes.');
      return;
    }
    if (store.importWorkspaces(selected)) {
      setPendingImport(null);
      notify(`${selected.length} workspace(s) importado(s) con decisión “${decision}”.`);
    }
  };

  const exportWorkspace = (format: 'json' | 'md' | 'txt' | 'checklist') => {
    if (!active) return;
    if (!store.saveNow()) return;
    const safeActive = sanitizeLinkedInWorkspace(active);
    const exportedWorkspace = format === 'json'
      ? { ...safeActive, lastBackupAt: new Date().toISOString() }
      : safeActive;
    let downloaded = false;
    if (format === 'json') {
      downloaded = downloadLocalFile(workspaceFilename(exportedWorkspace, 'json'), JSON.stringify(exportedWorkspace, null, 2), 'application/json;charset=utf-8');
    } else if (format === 'md') {
      downloaded = downloadLocalFile(workspaceFilename(safeActive, 'md'), buildLinkedInMarkdown(safeActive, findings), 'text/markdown;charset=utf-8');
    } else if (format === 'txt') {
      downloaded = downloadLocalFile(workspaceFilename(safeActive, 'txt'), buildLinkedInPlainText(safeActive), 'text/plain;charset=utf-8');
    } else {
      downloaded = downloadLocalFile(workspaceFilename(safeActive, 'md').replace(/\.md$/u, '-checklist.md'), buildLinkedInChecklist(safeActive), 'text/markdown;charset=utf-8');
    }
    if (!downloaded) return;
    if (format === 'json') updateActive(exportedWorkspace);
    notify(`Exportación ${format.toUpperCase()} preparada.`);
  };

  const exportAllBackups = (compact = false) => {
    if (!store.saveNow()) return;
    const now = new Date().toISOString();
    const workspaces = store.workspaces.map((workspace) => workspace.id === active?.id ? { ...workspace, lastBackupAt: now } : workspace);
    const content = compact ? buildCompactLinkedInBackup(workspaces) : buildLinkedInBackup(workspaces);
    if (!downloadLocalFile(compact ? 'linkedin-workspaces-backup-compacto.json' : 'linkedin-workspaces-backup.json', content, 'application/json;charset=utf-8')) return;
    if (active) updateActive({ ...active, lastBackupAt: now });
    notify(compact ? 'Backup compacto descargado sin historial.' : 'Backup completo descargado.');
  };

  const handleProfileChange = (profile: LinkedInProfileSnapshot) => {
    if (!active) return;
    if (editorMode === 'current') {
      const profileSection = section as LinkedInProfileSection;
      updateActive({
        ...active,
        current: profile,
        snapshotVerification: {
          ...active.snapshotVerification,
          [profileSection]: profileSectionHasContent(profile, profileSection) ? 'provisional' : 'empty',
        },
      });
      return;
    }
    updateActive({ ...active, draft: profile, steps: mergeSteps(active.steps, profile) });
  };

  const handleCopy = async (
    sectionId: LinkedInSection,
    entityId: string,
    text: string,
    open: boolean,
  ) => {
    if (!active) return false;
    const result = await copyLinkedInText(text);
    if (!result.ok) {
      setActionError(result.error);
      return false;
    }
    setActionError('');
    const step = active.steps.find((item) => item.section === sectionId && (item.entityId ?? '') === entityId);
    const copiedWorkspace = step ? updateWorkspaceStep(active, step.id, 'copied') : active;
    updateActive(copiedWorkspace);
    notify(result.method === 'fallback' ? 'Texto copiado mediante el método alternativo.' : 'Texto copiado. Todavía no está marcado como aplicado.');
    if (open) {
      const opened = openLinkedInProfile(active.profileUrl);
      if (!opened.ok) setActionError(`${opened.error} El texto sigue copiado.`);
    }
    return true;
  };

  const handleGuidedCopy = (step: LinkedInUpdateStep, text: string, open: boolean) => (
    handleCopy(step.section, step.entityId ?? '', text, open)
  );

  const copyPendingSectionChanges = async () => {
    const text = changes.filter((change) => change.section === section).map((change) => (
      `${change.label}: ${change.previousValue || '(vacío)'} -> ${change.nextValue || '(vacío)'}`
    )).join('\n\n');
    const result = await copyLinkedInText(text);
    if (!result.ok) setActionError(result.error);
    else notify('Cambios pendientes de la sección copiados como texto plano.');
  };

  const markSectionVerified = (profileSection: LinkedInProfileSection) => {
    if (!active) return;
    if (!profileSectionHasContent(active.current, profileSection)) {
      setActionError('La sección no tiene contenido actual para verificar.');
      return;
    }
    updateActive({
      ...active,
      snapshotVerification: { ...active.snapshotVerification, [profileSection]: 'verified' },
    });
    notify(`Sección ${profileSection} verificada manualmente.`);
  };

  const requestVerifyVisibleSections = () => {
    if (!active) return;
    const visibleSections = (Object.keys(active.snapshotVerification) as LinkedInProfileSection[])
      .filter((profileSection) => profileSectionHasContent(active.current, profileSection));
    setDialog({
      title: 'Verificar snapshot visible',
      description: `Se marcarán ${visibleSections.length} sección(es) con contenido como verificadas manualmente. Esta acción no consulta LinkedIn.`,
      confirmLabel: 'Marcar verificadas',
      onConfirm: () => updateActive({
        ...active,
        snapshotVerification: Object.fromEntries((Object.keys(active.snapshotVerification) as LinkedInProfileSection[]).map((profileSection) => [
          profileSection,
          profileSectionHasContent(active.current, profileSection) ? 'verified' : 'empty',
        ])) as LinkedInWorkspace['snapshotVerification'],
      }),
    });
  };

  const handleStepStatus = (stepId: string, status: LinkedInStepStatus) => {
    if (!active) return;
    const step = active.steps.find((item) => item.id === stepId);
    if (!step) return;
    let next = updateWorkspaceStep(active, stepId, status);
    if (status === 'applied') {
      next = appendWorkspaceHistory(next, {
        section: step.section,
        entityId: step.entityId ?? '',
        previousText: profileTextForSection(active.current, step.section, step.entityId),
        nextText: profileTextForSection(active.draft, step.section, step.entityId),
        reason: 'Paso marcado manualmente como aplicado.',
        source: 'Asistente guiado',
        status,
      });
    }
    updateActive(next);
  };

  const requestSyncCurrent = () => {
    if (!active) return;
    if (!store.saveNow()) return;
    const applied = active.steps.filter((step) => step.status === 'applied').length;
    setDialog({
      title: 'Tomar el borrador aplicado como actual',
      description: `Se copiarán únicamente ${applied} paso(s) marcados como aplicados. Los elementos pendientes, copiados, listos u omitidos conservarán el estado actual registrado.${backupRecommended ? ' Se recomienda exportar un backup antes de continuar.' : ''}`,
      confirmLabel: 'Actualizar snapshot',
      onConfirm: () => {
        updateActive(takeAppliedDraftAsCurrent(active));
        notify('El snapshot actual se sincronizó con los pasos aplicados.');
      },
    });
  };

  const requestRegenerate = () => {
    if (!active) return;
    if (!hasCVContent(sourceCV)) {
      setActionError('No hay un CV cargado. Volvé al Editor, cargá una variante y luego regenerá el borrador.');
      return;
    }
    const proposed = adaptCVToLinkedInDraft(sourceCV, active.targetRole, active.profileUrl);
    const regenerationChanges = compareLinkedInProfiles(active.draft, proposed);
    const labels = regenerationChanges.slice(0, 4).map((item) => item.label).join(', ');
    setDialog({
      title: 'Regenerar borrador desde el CV',
      description: `La comparación detectó ${regenerationChanges.length} cambio(s)${labels ? `: ${labels}` : ''}. Se reemplazará solo el borrador tras esta confirmación; el snapshot actual y el CV permanecerán intactos.`,
      confirmLabel: 'Regenerar borrador',
      onConfirm: () => {
        let next: LinkedInWorkspace = {
          ...active,
          draft: proposed,
          steps: buildUpdateSteps(proposed),
          sourcePresetId: sourceId === 'current' ? '' : sourceId,
        };
        next = appendWorkspaceHistory(next, {
          section: 'alignment',
          entityId: '',
          previousText: `${regenerationChanges.length} diferencia(s) antes de regenerar`,
          nextText: 'Borrador regenerado desde CVData',
          reason: 'Regeneración confirmada por el usuario.',
          source: sourceId === 'current' ? 'CV actual' : `Preset ${sourceId}`,
          status: 'ready',
        });
        updateActive(next);
        notify('Borrador regenerado. Revisá nuevamente las diferencias.');
      },
    });
  };

  const requestDelete = () => {
    if (!active) return;
    if (store.isFileOnly(active.id)) {
      setActionError('Este workspace proviene de linkedin.local. Eliminá manualmente su archivo JSON para quitarlo.');
      return;
    }
    setDialog({
      title: 'Eliminar workspace',
      description: `Se eliminará “${active.label}” del navegador. Esta acción no borra backups descargados.`,
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: () => {
        store.removeWorkspace(active.id);
        notify('Workspace eliminado del navegador.');
      },
    });
  };

  const dismissFinding = (finding: LinkedInAlignmentFinding, reason: string) => {
    if (!active) return;
    updateActive({
      ...active,
      dismissedFindings: [
        ...active.dismissedFindings.filter((item) => item.id !== finding.id),
        { id: finding.id, reason, dismissedAt: new Date().toISOString() },
      ],
    });
  };

  const restoreFinding = (finding: LinkedInAlignmentFinding) => {
    if (!active) return;
    updateActive({ ...active, dismissedFindings: active.dismissedFindings.filter((item) => item.id !== finding.id) });
  };

  const openProfile = () => {
    if (!active) return;
    const result = openLinkedInProfile(active.profileUrl);
    setActionError(result.ok ? '' : result.error);
  };

  const saveProfileUrl = () => {
    if (!active) return;
    const safeUrl = profileUrlInput.trim() ? safeLinkedInProfileUrl(profileUrlInput) : '';
    if (profileUrlInput.trim() && !safeUrl) {
      setActionError('La URL debe ser HTTPS, sin credenciales ni puertos, y pertenecer a linkedin.com.');
      return;
    }
    const next = {
      ...active,
      profileUrl: safeUrl,
      current: { ...active.current, profileUrl: safeUrl },
      draft: { ...active.draft, profileUrl: safeUrl },
    };
    if (!store.saveWorkspaceNow(next)) return;
    setProfileUrlInput(safeUrl);
    setActionError('');
    notify(safeUrl ? 'URL del perfil guardada. El contenido del workspace se mantuvo sin cambios.' : 'URL del perfil eliminada.');
  };

  const requestResetAssistant = () => {
    setDialog({
      title: 'Restablecer datos del Asistente LinkedIn',
      description: 'Se eliminarán únicamente cv_builder_linkedin_workspaces_v1, cv_builder_active_linkedin_workspace_v1 y cv_builder_linkedin_preferences_v1. No se modificarán cv_builder_current_cv, cv_builder_local_presets ni cv_builder_accent_theme. Antes de continuar podés exportar un backup.',
      confirmLabel: 'Restablecer Asistente LinkedIn',
      danger: true,
      onConfirm: () => {
        if (!store.resetAssistantData()) return;
        setShowCreation(true);
        setView('profile');
        notify('Los datos locales del Asistente LinkedIn fueron restablecidos. El CV y sus variantes permanecen intactos.');
      },
    });
  };

  return (
    <div className="linkedin-workspace flex min-h-0 flex-1 flex-col bg-slate-100" data-testid="linkedin-workspace">
      <div className="border-b border-slate-200 bg-white px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-56 flex-1 text-[11px] font-bold uppercase text-slate-500">Workspace
            <select value={store.activeId} onChange={(event) => store.setActiveId(event.target.value)} data-testid="linkedin-workspace-select" className="mt-1 h-9 w-full rounded border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900">
              <option value="">Sin workspace</option>{store.workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.label}</option>)}
            </select>
          </label>
          {!compactMode && <Button type="button" size="sm" onClick={() => active ? setShowCreation((value) => !value) : requestCreate()} data-testid="linkedin-create-toggle"><Plus size={14} className="mr-1.5" /> Crear desde CV</Button>}
          <input ref={importRef} type="file" multiple accept=".json,application/json" className="hidden" onChange={handleImport} data-testid="linkedin-import-input" />
          {!compactMode && <Button type="button" size="sm" variant="secondary" onClick={() => importRef.current?.click()}><Import size={14} className="mr-1.5" /> Importar workspace o backup LinkedIn</Button>}
          <Button type="button" size="sm" variant="secondary" disabled={store.workspaces.length === 0} onClick={() => exportAllBackups(false)} data-testid="linkedin-backup-all"><Archive size={14} className="mr-1.5" /> Exportar backup ahora</Button>
          {!compactMode && <Button type="button" size="sm" variant="secondary" disabled={store.workspaces.length === 0} onClick={() => exportAllBackups(true)}><Archive size={14} className="mr-1.5" /> Backup compacto</Button>}
          {!compactMode && <Button type="button" size="sm" variant="secondary" onClick={() => { if (store.saveNow()) notify('Guardado local solicitado.'); }}><Save size={14} className="mr-1.5" /> Guardar progreso</Button>}
          {!compactMode && <Button type="button" size="sm" variant="ghost" onClick={requestResetAssistant} data-testid="linkedin-reset-assistant"><Trash2 size={14} className="mr-1.5" /> Restablecer datos del Asistente LinkedIn</Button>}
          {active && <Button type="button" size="sm" variant={compactMode ? 'primary' : 'secondary'} onClick={() => store.setPreferences({ compactNavigation: !compactMode })}>{compactMode ? <Maximize2 size={14} className="mr-1.5" /> : <Minimize2 size={14} className="mr-1.5" />}{compactMode ? 'Modo normal' : 'Modo compacto'}</Button>}
        </div>
        <div className="mt-2 flex min-h-5 flex-wrap items-center gap-3 text-xs">
          <span className={store.saveState === 'error' ? 'text-red-700' : 'text-slate-500'}>{store.saveState === 'saving' ? 'Guardando…' : store.saveState === 'dirty' ? 'Cambios pendientes de guardado' : store.saveState === 'saved' ? 'Guardado localmente' : 'Almacenamiento local listo'}</span>
          {feedback && <span role="status" className="font-semibold text-emerald-700">{feedback}</span>}
          {actionError && <span role="alert" className="font-semibold text-red-700">{actionError}</span>}
          {store.error && <span role="alert" className="font-semibold text-red-700">{store.error}</span>}
          {!compactMode && active && store.preferences.lastStepId && active.steps.some((step) => step.id === store.preferences.lastStepId) && <Button type="button" size="sm" variant="ghost" onClick={() => setView('wizard')}>Continuar desde {active.steps.find((step) => step.id === store.preferences.lastStepId)?.label}</Button>}
        </div>
        {!compactMode && <p className="mt-1 text-[11px] text-slate-500">Acepta archivos exportados por el Asistente LinkedIn. Para usar un CV como fuente, utilizá Crear desde CV.</p>}
      </div>

      {store.recovery && <section className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 md:px-6" aria-labelledby="linkedin-recovery-title" data-testid="linkedin-recovery">
        <h2 id="linkedin-recovery-title" className="font-bold">Se aislaron datos dañados del Asistente LinkedIn</h2>
        <p className="mt-1 text-xs">{store.recovery.message} Podés exportarlos para diagnóstico, quitar solo las entradas corruptas o restablecer las claves del asistente.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => downloadLocalFile('linkedin-datos-problematicos.json', store.recovery?.raw ?? '', 'application/json;charset=utf-8')}><Download size={14} className="mr-1.5" /> Exportar JSON problemático</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => { if (store.discardRecoveredData()) notify('Se quitaron únicamente las entradas corruptas del almacenamiento LinkedIn.'); }}>Quitar datos corruptos</Button>
          <Button type="button" size="sm" variant="danger" onClick={requestResetAssistant}>Restablecer datos del Asistente LinkedIn</Button>
        </div>
      </section>}

      {(showCreation || !active) && (
        <section className="border-b border-slate-200 bg-slate-50 px-4 py-4 md:px-6" aria-labelledby="create-linkedin-title">
          <h2 id="create-linkedin-title" className="text-base font-bold text-slate-900">Crear perfil LinkedIn desde un CV</h2>
          <p className="mt-1 text-xs text-slate-500">La propuesta no se guarda hasta confirmar y nunca modifica el CV fuente.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <label className="text-xs font-semibold text-slate-600">CV fuente<select value={sourceId} onChange={(event) => { const nextId = event.target.value; const nextPreset = presets.find((preset) => preset.id === nextId); setSourceId(nextId); setNewTargetRole(nextPreset?.data.personalInfo.title ?? currentCV.personalInfo.title); }} data-testid="linkedin-source-select" className="mt-1 h-9 w-full rounded border border-slate-300 bg-white px-2 font-normal"><option value="current">CV actual</option>{presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select></label>
            <Input id="linkedin-new-label" label="Nombre del workspace" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} />
            <Input id="linkedin-new-target" label="Puesto objetivo" value={newTargetRole} onChange={(event) => setNewTargetRole(event.target.value)} />
            <Input id="linkedin-new-url" label="URL del perfil (opcional)" type="url" placeholder="https://www.linkedin.com/in/perfil" value={newProfileUrl} onChange={(event) => setNewProfileUrl(event.target.value)} />
            <label className="text-xs font-semibold text-slate-600">Estado inicial<select value={currentInitialization} onChange={(event) => setCurrentInitialization(event.target.value as 'empty' | 'provisional')} className="mt-1 h-9 w-full rounded border border-slate-300 bg-white px-2 font-normal"><option value="empty">Snapshot vacío</option><option value="provisional">Usar borrador como base provisional</option></select></label>
          </div>
          {currentInitialization === 'provisional' && <p className="mt-2 text-xs font-semibold text-amber-800">La base provisional no fue leída de LinkedIn. Todas sus secciones deberán verificarse manualmente y ningún paso quedará aplicado.</p>}
          {linkedInProfileUrlWarning(newProfileUrl) && <p className="mt-2 text-xs text-amber-800">{linkedInProfileUrlWarning(newProfileUrl)}</p>}
          {previewWorkspace && <p className="mt-3 border-l-2 border-blue-600 bg-blue-50 px-3 py-2 text-xs text-blue-950" data-testid="linkedin-create-summary">Resumen: {creationSummary(previewWorkspace)}. Titular y Acerca de se derivan sin agregar hechos.</p>}
          <div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={requestCreate} data-testid="linkedin-create-confirm"><CheckCircle2 size={14} className="mr-1.5" /> Revisar y confirmar</Button>{active && <Button type="button" size="sm" variant="ghost" onClick={() => setShowCreation(false)}>Cancelar</Button>}</div>
        </section>
      )}

      {active && (
        <>
          {!compactMode && <div className="border-b border-slate-200 bg-white px-4 py-3 md:px-6">
            <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1.5fr_auto_auto] lg:items-end">
              <Input label="Nombre" value={active.label} onChange={(event) => updateActive({ ...active, label: event.target.value })} />
              <Input label="Objetivo" value={active.targetRole} onChange={(event) => updateActive({ ...active, targetRole: event.target.value })} />
              <Input label="Perfil de LinkedIn" type="url" value={profileUrlInput} onChange={(event) => setProfileUrlInput(event.target.value)} data-testid="linkedin-profile-url" />
              <Button type="button" size="sm" variant="secondary" onClick={saveProfileUrl} data-testid="linkedin-save-profile-url"><Save size={14} className="mr-1.5" /> Guardar URL</Button>
              <Button type="button" size="sm" variant="secondary" onClick={openProfile}><ExternalLink size={14} className="mr-1.5" /> Abrir mi perfil</Button>
            </div>
            {linkedInProfileUrlWarning(profileUrlInput) && <p className="mt-2 text-xs text-amber-800">{linkedInProfileUrlWarning(profileUrlInput)}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={() => { const copy = duplicateLinkedInWorkspace(active, `${active.label} - variante`); store.upsertWorkspace(copy); notify('Variante duplicada. Ajustá solo narrativa, orden y énfasis.'); }}><CopyPlus size={14} className="mr-1.5" /> Duplicar variante</Button>
              <Button type="button" size="sm" variant="secondary" onClick={requestRegenerate}><RefreshCw size={14} className="mr-1.5" /> Regenerar desde CV</Button>
              <Button type="button" size="sm" variant="secondary" onClick={requestSyncCurrent}>Tomar aplicados como actuales</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => exportWorkspace('json')} data-testid="linkedin-export-json"><Download size={14} className="mr-1.5" /> JSON</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => exportWorkspace('md')} data-testid="linkedin-export-markdown"><FileText size={14} className="mr-1.5" /> Markdown</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => exportWorkspace('txt')}>Texto</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => exportWorkspace('checklist')}>Checklist</Button>
              <Button type="button" size="sm" variant="secondary" onClick={requestVerifyVisibleSections}><ShieldCheck size={14} className="mr-1.5" /> Verificar snapshot visible</Button>
              <Button type="button" size="sm" variant="danger" onClick={requestDelete}><Trash2 size={14} className="mr-1.5" /> Eliminar</Button>
            </div>
            {backupRecommended && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-amber-600 bg-amber-50 px-3 py-2 text-xs text-amber-950"><span>Backup recomendado: {active.lastBackupAt ? 'la última copia es antigua o anterior al progreso actual' : 'este workspace todavía no registra una descarga de backup'}.</span><Button type="button" size="sm" variant="secondary" onClick={() => exportAllBackups(false)}>Exportar backup ahora</Button></div>}
            <details className="mt-3 text-xs text-slate-600"><summary className="inline-flex cursor-pointer items-center gap-1 font-semibold"><Settings size={14} /> Límites editoriales y retención</summary><div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><Input label="Titular" type="number" value={active.settings.headlineSoftLimit} onChange={(event) => updateActive({ ...active, settings: { ...active.settings, headlineSoftLimit: Number(event.target.value) } })} /><Input label="Acerca de" type="number" value={active.settings.aboutSoftLimit} onChange={(event) => updateActive({ ...active, settings: { ...active.settings, aboutSoftLimit: Number(event.target.value) } })} /><Input label="Aptitudes principales" type="number" value={active.settings.primarySkillCount} onChange={(event) => updateActive({ ...active, settings: { ...active.settings, primarySkillCount: Number(event.target.value) } })} /><Input label="Historial" type="number" value={active.settings.historyLimit} onChange={(event) => updateActive({ ...active, settings: { ...active.settings, historyLimit: Number(event.target.value) } })} /><Input label="Autosave (ms)" type="number" value={active.settings.autosaveDelayMs} onChange={(event) => updateActive({ ...active, settings: { ...active.settings, autosaveDelayMs: Number(event.target.value) } })} /></div></details>
          </div>}

          {!compactMode && activeHasDraft && <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 md:px-6" aria-label="Vistas del asistente LinkedIn">
            {workspaceViews.map((item) => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setView(item.id)} data-testid={`linkedin-view-${item.id}`} className={`flex h-11 shrink-0 items-center gap-2 border-b-2 px-2 text-xs font-semibold ${view === item.id ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Icon size={15} aria-hidden="true" />{item.label}{item.id === 'diff' && <span>({changes.length})</span>}{item.id === 'wizard' && progress && <span>({progress.pending})</span>}</button>; })}
          </nav>}

          {activeHasDraft && <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
            <div className="mx-auto max-w-[1500px]">
              {compactMode ? (
                <GuidedUpdater compact workspace={active} initialStepId={store.preferences.lastStepId} initialFilter={store.preferences.stepFilter} onNavigationChange={(lastStepId, stepFilter) => store.setPreferences({ lastStepId, stepFilter })} onCopy={handleGuidedCopy} onStatus={handleStepStatus} onNotes={(stepId, notes) => updateActive(updateWorkspaceStep(active, stepId, active.steps.find((item) => item.id === stepId)?.status ?? 'pending', notes))} onOpenProfile={openProfile} />
              ) : <>
                {view === 'profile' && <><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2">{editorMode === 'current' && <><span className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold">Estado: {active.snapshotVerification[section as LinkedInProfileSection] === 'verified' ? 'Verificado manualmente' : active.snapshotVerification[section as LinkedInProfileSection] === 'provisional' ? 'Base provisional' : 'Sin completar'}</span><Button type="button" size="sm" variant="secondary" disabled={!profileSectionHasContent(active.current, section as LinkedInProfileSection)} onClick={() => markSectionVerified(section as LinkedInProfileSection)}>Marcar sección como verificada</Button><label className="text-xs"><input type="checkbox" className="mr-1.5" checked={unverifiedOnly} onChange={(event) => setUnverifiedOnly(event.target.checked)} />Solo secciones no verificadas</label></>}<Button type="button" size="sm" variant="ghost" disabled={!changes.some((change) => change.section === section)} onClick={() => void copyPendingSectionChanges()}>Copiar cambios pendientes de esta sección</Button></div><div className="inline-flex rounded border border-slate-300 bg-white p-0.5" aria-label="Perfil editado"><button type="button" onClick={() => setEditorMode('draft')} className={`h-8 px-3 text-xs font-semibold ${editorMode === 'draft' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Borrador objetivo</button><button type="button" onClick={() => setEditorMode('current')} data-testid="linkedin-edit-current" className={`h-8 px-3 text-xs font-semibold ${editorMode === 'current' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Estado actual declarado</button></div></div><ProfileEditor profile={editorMode === 'draft' ? active.draft : active.current} mode={editorMode} section={section} headlineLimit={active.settings.headlineSoftLimit} aboutLimit={active.settings.aboutSoftLimit} profileUrl={active.profileUrl} verification={active.snapshotVerification} unverifiedOnly={editorMode === 'current' && unverifiedOnly} onSectionChange={setSection} onChange={handleProfileChange} onCopy={(sectionId, entityId, text, open) => { void handleCopy(sectionId, entityId, text, open); }} /></>}
                {view === 'diff' && <DiffPanel changes={changes} />}
                {view === 'alignment' && <AlignmentPanel findings={findings} onDismiss={dismissFinding} onRestore={restoreFinding} />}
                {view === 'wizard' && <GuidedUpdater workspace={active} initialStepId={store.preferences.lastStepId} initialFilter={store.preferences.stepFilter} onNavigationChange={(lastStepId, stepFilter) => store.setPreferences({ lastStepId, stepFilter })} onCopy={handleGuidedCopy} onStatus={handleStepStatus} onNotes={(stepId, notes) => updateActive(updateWorkspaceStep(active, stepId, active.steps.find((item) => item.id === stepId)?.status ?? 'pending', notes))} onOpenProfile={openProfile} />}
                {view === 'evidence' && <EvidencePanel evidence={active.evidence} onChange={(evidence) => updateActive({ ...active, evidence })} onError={setActionError} />}
                {view === 'history' && <HistoryPanel history={active.history} />}
              </>}
            </div>
          </div>}
          {!activeHasDraft && <section className="m-4 border border-amber-300 bg-amber-50 p-5 md:m-6" aria-labelledby="linkedin-empty-draft-title" data-testid="linkedin-empty-draft">
            <h2 id="linkedin-empty-draft-title" className="text-base font-bold text-amber-950">Este workspace no tiene un borrador válido.</h2>
            <p className="mt-2 text-sm text-amber-900">No se mostrará un editor vacío. Podés regenerarlo desde un CV, elegir otra fuente, importar un workspace LinkedIn válido o eliminar únicamente este workspace.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={requestRegenerate}><RefreshCw size={14} className="mr-1.5" /> Regenerar desde el CV actual</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => setShowCreation(true)}>Elegir otro CV</Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => importRef.current?.click()}>Importar workspace LinkedIn</Button>
              <Button type="button" size="sm" variant="danger" onClick={requestDelete}>Eliminar workspace vacío</Button>
            </div>
          </section>}
        </>
      )}

      <ConfirmDialog open={Boolean(dialog)} title={dialog?.title ?? ''} description={dialog?.description ?? ''} confirmLabel={dialog?.confirmLabel ?? 'Confirmar'} danger={dialog?.danger} onCancel={() => setDialog(null)} onConfirm={() => { const action = dialog?.onConfirm; setDialog(null); action?.(); }} />
      {pendingImport && <ImportConflictDialog conflicts={pendingImport.workspaces.filter((workspace) => pendingImport.conflictIds.has(workspace.id)).map((workspace) => `${workspace.label} (${workspace.id})`)} onReplace={() => finishConflictingImport('replace')} onCopy={() => finishConflictingImport('copy')} onSkip={() => finishConflictingImport('skip')} onCancel={() => setPendingImport(null)} />}
    </div>
  );
};

export default LinkedInWorkspaceView;
