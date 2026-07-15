import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { resolvePopplerTool } from '../scripts/popplerPaths.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opportunityFixture = JSON.parse(await readFile(path.join(projectRoot, 'examples', 'opportunity-workspace.example.json'), 'utf8'));
const cvFixture = JSON.parse(await readFile(path.join(projectRoot, 'examples', 'preset.example.json'), 'utf8'));
const PDFTOTEXT_PATH = resolvePopplerTool('pdftotext', 'PDFTOTEXT_PATH');
const PDFINFO_PATH = resolvePopplerTool('pdfinfo', 'PDFINFO_PATH');
const scenarioA = 'Estamos sumando un Desarrollador .NET Jr para incorporarse a nuestro equipo. Buscamos estudiantes o graduados de Sistemas con conocimientos en C#, ASP.NET Core, SQL Server, Entity Framework y Git. Se valora experiencia con Docker y APIs REST. Modalidad híbrida en CABA. Enviar CV a talento@example.test. Publicado hace 2 días.';
const scenarioB = 'Búsqueda de Analista Funcional Jr. Requisitos: relevamiento de requerimientos, documentación funcional, casos de uso, SQL y trabajo con equipos de desarrollo. Se valoran conocimientos de APIs, Jira y metodologías ágiles. Posición remota para Argentina. Postularse mediante el enlace. Publicada ayer.';

const launchBrowser = async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.trim();
  if (executablePath) return chromium.launch({ headless: true, executablePath });
  try { return await chromium.launch({ headless: true, channel: 'chrome' }); }
  catch { return chromium.launch({ headless: true, channel: 'msedge' }); }
};

test('valida el dominio y el flujo local del Radar de Oportunidades', { timeout: 120_000 }, async () => {
  execFileSync('git', ['check-ignore', '-q', 'opportunities.local/private-workspace.json'], { cwd: projectRoot });
  assert.throws(() => execFileSync('git', ['check-ignore', '-q', 'opportunities.local/.gitkeep'], { cwd: projectRoot }));
  const fixtureText = JSON.stringify(opportunityFixture).toLocaleLowerCase('es');
  assert.match(fixtureText, /example\.invalid/u);

  const server = await createServer({ root: projectRoot, server: { host: '::1', port: 0, strictPort: false }, logLevel: 'error' });
  let browser;
  let context;
  let page;
  try {
    await server.listen();
    const address = server.httpServer?.address();
    assert(address && typeof address !== 'string');
    const origin = `http://[::1]:${address.port}`;
    browser = await launchBrowser();
    context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const requestFailures = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('requestfailed', (request) => requestFailures.push(`${request.method()} ${request.url()} ${request.failure()?.errorText ?? ''}`));
    await page.route('**/api/local-presets', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"presets":[]}' }));
    await page.route('**/api/local-opportunity-workspaces', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"workspaces":[]}' }));
    await page.goto(`${origin}/?view=opportunities`, { waitUntil: 'domcontentloaded' });

    const audit = await page.evaluate(async ({ fixture, cv }) => {
      const schema = await import('/src/features/opportunities/model/schema.ts');
      const dates = await import('/src/features/opportunities/utils/dates.ts');
      const capture = await import('/src/features/opportunities/utils/capture.ts');
      const extractor = await import('/src/features/opportunities/utils/extractor.ts');
      const duplicates = await import('/src/features/opportunities/utils/duplicates.ts');
      const matching = await import('/src/features/opportunities/utils/matching.ts');
      const adapter = await import('/src/features/opportunities/utils/cvAdapter.ts');
      const packs = await import('/src/features/opportunities/utils/applicationPack.ts');
      const exports = await import('/src/features/opportunities/utils/exports.ts');
      const storage = await import('/src/features/opportunities/services/storage.ts');
      const parsed = schema.parseOpportunityWorkspace(fixture);
      const migrated = schema.parseOpportunityWorkspace({ ...fixture, version: 0 });
      let futureRejected = false;
      let invalidRejected = false;
      let oversizedRejected = false;
      try { schema.parseOpportunityWorkspace({ ...fixture, version: 99 }); } catch { futureRejected = true; }
      try { schema.parseOpportunityWorkspace({}); } catch { invalidRejected = true; }
      try { schema.parseOpportunityWorkspace('x'.repeat(4_100_000)); } catch { oversizedRejected = true; }
      const polluted = JSON.parse(JSON.stringify(fixture));
      polluted.settings = JSON.parse('{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}');
      schema.parseOpportunityWorkspace(polluted);

      const capturedAt = '2026-07-14T12:00:00.000Z';
      const dateValues = ['hoy', 'ayer', 'hace 3 horas', 'hace 7 días', '2 hours ago', '8 days ago', '2026-07-13', '13/07/2026', 'sin fecha'].map((value) => dates.parsePublishedDate(value, capturedAt));
      const txt = capture.parseOpportunityImport('batch.txt', 'Primera publicación\n---\nSegunda publicación');
      const markdown = capture.parseOpportunityImport('batch.md', '# Primera\n---\n# Segunda');
      const json = capture.parseOpportunityImport('batch.json', JSON.stringify([{ text: 'Vacante JSON' }]));
      const csv = capture.parseOpportunityImport('batch.csv', 'texto,url\n"Vacante CSV","https://jobs.example.invalid/csv"');
      const eml = capture.parseOpportunityImport('mail.eml', 'Subject: Vacante por correo\nFrom: Recruiter Ficticio <test@example.invalid>\nDate: 2026-07-13\nContent-Type: text/plain\n\nBuscamos C# junior. https://jobs.example.invalid/mail');
      let attachmentRejected = false;
      try { capture.parseOpportunityImport('mail.eml', 'Content-Disposition: attachment\n\ndata'); } catch { attachmentRejected = true; }

      const extracted = extractor.extractOpportunity({
        text: 'Vacante: Desarrollador .NET Junior\nEmpresa: Nube Clara Software\nRequisitos excluyentes: C#, SQL Server y Git.\nDeseable: Entity Framework Core.\nModalidad híbrida.\nContacto: test@example.invalid\nhttps://jobs.example.invalid/apply',
        date: 'hace 2 días', author: 'Recruiter Ficticio',
      }, capturedAt);
      const noInvention = extractor.extractOpportunity({ text: 'Se comparte una oportunidad sin más datos.' }, capturedAt);
      const duplicate = duplicates.findDuplicate(parsed.opportunities[2], parsed.opportunities.slice(0, 2));
      const falsePositive = duplicates.findDuplicate(extractor.extractOpportunity({ text: 'Curso de cocina y organización doméstica.' }), [extracted]);
      const cvBefore = JSON.stringify(cv.data);
      const findings = matching.compareOpportunityWithCV(extracted, cv.data);
      const draft = adapter.createOpportunityCvDraft(extracted, cv.data, findings, cv.id);
      const acceptedDraft = draft.changes[0] ? adapter.acceptCvChange(draft, draft.changes[0].id) : draft;
      const rejectedChange = draft.changes[0] ? adapter.rejectCvChange(draft, draft.changes[0].id) : draft;
      const pack = packs.createApplicationPack(extracted, cv.data, findings, cv.id);
      const backup = exports.buildOpportunityBackup([parsed]);
      const roundTrip = schema.parseOpportunityWorkspaceList(backup);

      localStorage.removeItem(storage.OPPORTUNITY_WORKSPACES_STORAGE_KEY);
      const confirmedWorkspace = structuredClone(parsed);
      confirmedWorkspace.opportunities[0].extraction.title.confirmed = true;
      storage.saveOpportunityWorkspaces([confirmedWorkspace]);
      const saved = storage.loadOpportunityWorkspacesRecovering();
      localStorage.setItem(storage.OPPORTUNITY_WORKSPACES_STORAGE_KEY, '{invalid');
      const corrupt = storage.loadOpportunityWorkspacesRecovering();
      const originalSetItem = Storage.prototype.setItem;
      let quotaCode = '';
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === storage.OPPORTUNITY_WORKSPACES_STORAGE_KEY) throw new DOMException('full', 'QuotaExceededError');
        return originalSetItem.call(this, key, value);
      };
      try { storage.saveOpportunityWorkspaces([parsed]); } catch (error) { quotaCode = error.code; }
      Storage.prototype.setItem = originalSetItem;
      localStorage.removeItem(storage.OPPORTUNITY_WORKSPACES_STORAGE_KEY);

      return {
        count: parsed.opportunities.length,
        migratedVersion: migrated.version,
        futureRejected, invalidRejected, oversizedRejected,
        prototypeClean: Object.prototype.polluted === undefined && ({}).polluted === undefined,
        dates: dateValues.map((item) => item.recency),
        imports: [txt.items.length, markdown.items.length, json.items.length, csv.items.length, eml.items.length],
        attachmentRejected,
        extracted: { title: extracted.title, company: extracted.company, technologies: extracted.technologies.map((item) => item.canonicalName), desired: extracted.technologies.find((item) => item.canonicalName === 'Entity Framework Core')?.kind, mode: extracted.workMode, email: extracted.contact.email, url: extracted.applicationUrl },
        noInvention: { title: noInvention.title, company: noInvention.company, date: noInvention.dateInfo.recency },
        duplicate: duplicate?.confidence, falsePositive: Boolean(falsePositive),
        matchStatuses: findings.map((item) => item.status), evidenceCount: findings.reduce((total, item) => total + item.evidence.length, 0),
        cvUnchanged: JSON.stringify(cv.data) === cvBefore && JSON.stringify(draft.baseCV) === cvBefore,
        proposalLeavesBase: draft.adaptedCV.personalInfo.title === cv.data.personalInfo.title,
        acceptedAppliesChange: !draft.changes[0] || acceptedDraft.adaptedCV.personalInfo.title !== draft.adaptedCV.personalInfo.title,
        reorderedWithoutMutation: JSON.stringify(draft.adaptedCV) !== '' && JSON.stringify(cv.data) === cvBefore,
        rejectedStatus: rejectedChange.changes[0]?.status ?? '',
        pack: { messages: pack.messages.length, placeholders: pack.messages.some((item) => item.body.includes('[Confirmar')), checklist: pack.checklist.length, cvDraft: Boolean(pack.cvDraft) },
        roundTrip: roundTrip.length,
        storage: { saved: saved.workspaces.length, confirmed: saved.workspaces[0]?.opportunities[0]?.extraction.title.confirmed, corrupt: corrupt.recovery?.rejectedCount, quotaCode },
        csvNeutralized: exports.neutralizeCsvFormula('=1+1'),
        unsafeUrls: [extractor.safeExternalUrl('javascript:alert(1)'), extractor.safeExternalUrl('data:text/plain,x'), extractor.safeExternalUrl('file:///x'), extractor.safeExternalUrl('https://user:pass@example.invalid/x')],
      };
    }, { fixture: opportunityFixture, cv: cvFixture });

    assert.equal(audit.count, 8);
    assert.equal(audit.migratedVersion, 1);
    assert.equal(audit.futureRejected && audit.invalidRejected && audit.oversizedRejected && audit.prototypeClean, true);
    assert.deepEqual(audit.dates, ['recent', 'recent', 'recent', 'recent', 'recent', 'old', 'recent', 'recent', 'unknown']);
    assert.deepEqual(audit.imports, [2, 2, 1, 1, 1]);
    assert.equal(audit.attachmentRejected, true);
    assert.match(audit.extracted.title, /Desarrollador .NET Junior/u);
    assert.equal(audit.extracted.company, 'Nube Clara Software');
    assert(audit.extracted.technologies.includes('C#') && audit.extracted.technologies.includes('SQL Server'));
    assert.equal(audit.extracted.desired, 'desired');
    assert.equal(audit.extracted.mode, 'hybrid');
    assert.equal(audit.noInvention.title, '');
    assert.equal(audit.noInvention.company, '');
    assert.equal(audit.noInvention.date, 'unknown');
    assert.equal(audit.duplicate, 'high');
    assert.equal(audit.falsePositive, false);
    assert(audit.matchStatuses.includes('backed'));
    assert(audit.evidenceCount > 0);
    assert.equal(audit.cvUnchanged && audit.reorderedWithoutMutation, true);
    assert.equal(audit.proposalLeavesBase && audit.acceptedAppliesChange, true);
    assert.equal(audit.rejectedStatus, 'rejected');
    assert.equal(audit.pack.messages, 6);
    assert.equal(audit.pack.checklist, 11);
    assert.equal(audit.pack.cvDraft, true);
    assert.equal(audit.roundTrip, 1);
    assert.deepEqual(audit.storage, { saved: 1, confirmed: true, corrupt: 1, quotaCode: 'quota' });
    assert.equal(audit.csvNeutralized, "'=1+1");
    assert(audit.unsafeUrls.every((value) => value === ''));

    await page.evaluate(() => localStorage.clear());
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    console.info('E2E: editor limpio');
    const importDialog = page.waitForEvent('dialog');
    await page.getByTestId('import-local-presets-input').setInputFiles(path.join(projectRoot, 'examples', 'preset.example.json'));
    await (await importDialog).accept();
    const loadDialog = page.waitForEvent('dialog');
    const loadClick = page.getByTestId('load-local-preset').click();
    await (await loadDialog).accept();
    await loadClick;
    console.info('E2E: preset cargado');
    await page.getByTestId('show-opportunities').click();
    await page.getByTestId('opportunities-workspace').waitFor();
    assert.match(await page.getByTestId('opportunity-cv-context').innerText(), /Alex Rivera.*Desarrollador\/a Backend Junior/su);
    const workspaceDialog = page.waitForEvent('dialog');
    const workspaceClick = page.getByRole('button', { name: 'Nuevo', exact: true }).click();
    await (await workspaceDialog).accept('Postulaciones E2E');
    await workspaceClick;
    await page.getByText('Este workspace está listo para comenzar.').waitFor();
    for (const label of ['Agregar publicación', 'Importar', 'Configurar búsquedas']) assert.equal(await page.getByRole('button', { name: label, exact: true }).count(), 1);
    const cvBeforeFlow = await page.evaluate(() => localStorage.getItem('cv_builder_current_cv'));
    const originalPresetBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_local_presets') ?? '[]').find((item) => item.id === 'backend-junior-example')?.data);
    await page.getByTestId('add-opportunities').click();
    await page.getByTestId('opportunity-capture-text').fill(scenarioA);
    await page.getByLabel('URL').fill('https://jobs.example.test/dotnet-jr?utm_source=e2e');
    await page.getByTestId('opportunity-preview-capture').click();
    const preview = page.getByTestId('opportunity-capture-preview');
    await preview.getByText('Desarrollador .NET Jr', { exact: true }).waitFor();
    await preview.getByText(/Empresa pendiente.*recent/su).waitFor();
    assert.match(await preview.innerText(), /\d+ tecnologías/iu);
    await page.getByTestId('opportunity-confirm-capture').click();
    console.info('E2E: oportunidad guardada');
    await page.getByTestId('opportunity-detail').waitFor();
    const detail = page.getByTestId('opportunity-detail');
    assert.equal(await detail.getByPlaceholder('Cargo pendiente').inputValue(), 'Desarrollador .NET Jr');
    assert.equal(await detail.getByPlaceholder('Empresa pendiente').inputValue(), '');
    assert.match(await detail.innerText(), /CABA.*hybrid|hybrid.*CABA/su);
    assert.match(await detail.innerText(), /Docker · desired/u);
    const confirmFields = detail.getByRole('button', { name: 'Confirmar', exact: true });
    while (await confirmFields.count()) await confirmFields.first().click();
    await page.getByTestId('opportunity-detail').getByRole('button', { name: 'Preparar postulación', exact: true }).click();
    await page.getByTestId('prepare-opportunity-pack').click();
    await page.getByText('Borrador de CV y diff').waitFor();
    console.info('E2E: pack creado');
    assert.equal(await page.getByTestId('opportunity-export-pdf').isDisabled(), true);
    const pendingAccepts = page.getByRole('button', { name: 'Aceptar', exact: true });
    const pendingAcceptCount = await pendingAccepts.count();
    assert(pendingAcceptCount > 0);
    for (let index = 0; index < pendingAcceptCount; index += 1) await pendingAccepts.nth(index).click();
    console.info('E2E: cambios aceptados');
    assert.equal(await page.getByTestId('opportunity-export-pdf').isEnabled(), true);
    await page.getByTestId('save-opportunity-preset').click();
    await page.getByText('La variante se guardó en las versiones privadas del navegador.').waitFor();
    const presetsAfterVariant = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_local_presets') ?? '[]'));
    assert.equal(JSON.stringify(presetsAfterVariant.find((item) => item.id === 'backend-junior-example')?.data), JSON.stringify(originalPresetBefore));
    assert(presetsAfterVariant.some((item) => item.label.includes('Desarrollador .NET Jr')));
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }));
    await page.getByRole('button', { name: 'Copiar', exact: true }).first().click();
    await page.waitForTimeout(800);
    const beforeApplied = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]').find((workspace) => workspace.label === 'Postulaciones E2E')?.opportunities[0]?.status);
    assert.notEqual(beforeApplied, 'applied');
    await page.route('**/api/export-pdf', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"controlled"}' }), { times: 1 });
    await page.getByTestId('opportunity-export-pdf').click();
    await page.getByText('El exportador ATS no devolvió un PDF válido.').waitFor();
    assert.equal(await page.getByTestId('opportunity-export-pdf').isEnabled(), true);
    const pdfDownloadPromise = page.waitForEvent('download');
    await page.getByTestId('opportunity-export-pdf').click();
    const pdfDownload = await pdfDownloadPromise;
    console.info('E2E: PDF descargado');
    assert.match(pdfDownload.suggestedFilename(), /Desarrollador_NET_Jr/iu);
    assert((await readFile(await pdfDownload.path())).length > 10_000);
    const screenshotDirectory = path.join(projectRoot, 'test-results');
    await mkdir(screenshotDirectory, { recursive: true });
    const acceptedPdfPath = path.join(screenshotDirectory, 'acceptance-adapted.pdf');
    await pdfDownload.saveAs(acceptedPdfPath);
    const extractedPdf = execFileSync(PDFTOTEXT_PATH, [acceptedPdfPath, '-'], { encoding: 'utf8' });
    const pdfInfo = execFileSync(PDFINFO_PATH, [acceptedPdfPath], { encoding: 'utf8' });
    assert.match(extractedPdf, /Alex Rivera/u);
    assert.match(extractedPdf, /Desarrollador \.NET Jr/iu);
    assert.doesNotMatch(extractedPdf, /Desarrollador\/a Backend Junior/u);
    assert.match(pdfInfo, /^Pages:\s+1\s*$/imu);
    await page.evaluate(() => { window.open = (url) => { window.__openedOpportunityUrl = String(url); return window; }; });
    await page.getByRole('button', { name: 'Abrir postulación', exact: true }).click();
    assert.match(await page.evaluate(() => window.__openedOpportunityUrl ?? ''), /^https:\/\/jobs\.example\.test\/dotnet-jr/u);
    assert.notEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]').find((workspace) => workspace.label === 'Postulaciones E2E')?.opportunities[0]?.status), 'applied');
    await page.evaluate(() => { window.open = () => null; });
    await page.getByRole('button', { name: 'Abrir postulación', exact: true }).click();
    await page.getByText('La URL no es HTTPS válida o el navegador bloqueó la apertura.').waitFor();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('controlled clipboard failure'); } } });
      document.execCommand = () => false;
    });
    await page.getByRole('button', { name: 'Copiar', exact: true }).first().click();
    await page.getByText('No se pudo copiar el texto.').waitFor();
    const appliedDialog = page.waitForEvent('dialog');
    const appliedClick = page.getByTestId('mark-opportunity-applied').click();
    await (await appliedDialog).accept();
    await appliedClick;
    console.info('E2E: marcada aplicada');
    await page.waitForTimeout(900);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByTestId('opportunities-workspace').waitFor();
    const afterFlow = await page.evaluate(() => ({
      status: JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]').find((workspace) => workspace.label === 'Postulaciones E2E')?.opportunities[0]?.status,
      cv: localStorage.getItem('cv_builder_current_cv'),
    }));
    assert.equal(afterFlow.status, 'applied');
    assert.equal(afterFlow.cv, cvBeforeFlow);
    const download = page.waitForEvent('download');
    await page.getByTestId('opportunity-backup').click();
    const backupDownload = await download;
    assert.equal(backupDownload.suggestedFilename(), 'opportunities-backup.json');
    const backupPath = await backupDownload.path();
    assert(backupPath);
    await page.getByTestId('opportunity-backup-import').setInputFiles(backupPath);
    await page.getByRole('dialog', { name: 'Resolver conflictos de importación' }).waitFor();
    for (const label of ['Reemplazar', 'Importar como copia', 'Fusionar', 'Omitir existentes', 'Cancelar']) assert.equal(await page.getByRole('button', { name: label, exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Importar como copia', exact: true }).click();
    console.info('E2E: backup restaurado');
    assert((await page.getByTestId('opportunity-workspace-select').locator('option').count()) >= 3);

    const captureThroughUi = async (text, url = '') => {
      await page.getByTestId('add-opportunities').click();
      await page.getByTestId('opportunity-capture-text').fill(text);
      if (url) await page.getByLabel('URL').fill(url);
      await page.getByTestId('opportunity-preview-capture').click();
      const card = page.getByTestId('opportunity-capture-preview').last();
      await card.waitFor();
      return card;
    };

    const functionalPreview = await captureThroughUi(scenarioB, 'https://jobs.example.test/functional-jr');
    assert.match(await functionalPreview.innerText(), /Analista Funcional Jr/u);
    await page.getByTestId('opportunity-confirm-capture').click();
    const functionalDetail = page.getByTestId('opportunity-detail');
    assert.equal(await functionalDetail.getByPlaceholder('Cargo pendiente').inputValue(), 'Analista Funcional Jr');
    assert.match(await functionalDetail.innerText(), /remote.*Argentina|Argentina.*remote/su);
    assert.match(await functionalDetail.innerText(), /SQL · required.*Se valoran conocimientos de APIs, Jira y metodologías ágiles\. \(desired\)/su);
    await functionalDetail.getByRole('button', { name: 'Preparar postulación', exact: true }).click();
    await page.getByText('Comparación con CV actual').waitFor();
    assert.match(await page.getByTestId('opportunity-preparation').innerText(), /backed|partial|not-backed|unknown/u);
    await page.getByRole('button', { name: 'Volver a la bandeja', exact: true }).click();

    const ambiguousPreview = await captureThroughUi('Gran oportunidad para sumarse a nuestro equipo de tecnología. Buscamos una persona con ganas de aprender. Contactame por privado.');
    assert.match(await ambiguousPreview.innerText(), /Cargo pendiente.*Empresa pendiente.*0 TECNOLOGÍAS/su);
    await page.getByTestId('opportunity-confirm-capture').click();
    const ambiguousDetail = page.getByTestId('opportunity-detail');
    assert.equal(await ambiguousDetail.getByPlaceholder('Cargo pendiente').inputValue(), '');
    assert.equal(await ambiguousDetail.getByPlaceholder('Empresa pendiente').inputValue(), '');
    await ambiguousDetail.getByPlaceholder('Cargo pendiente').fill('Analista Junior');
    await ambiguousDetail.getByPlaceholder('Empresa pendiente').fill('Empresa Ficticia');

    const oldPreview = await captureThroughUi('Vacante: QA Funcional Junior\nEmpresa: Pruebas Ficticias\nRequisitos: casos de uso y SQL. Publicado hace 12 días.');
    assert.match(await oldPreview.innerText(), /old/u);
    await page.getByTestId('opportunity-confirm-capture').click();
    await page.getByText('Publicación antigua.', { exact: true }).waitFor();
    assert.equal(await page.getByTestId('opportunity-detail').getByRole('button', { name: 'Preparar postulación', exact: true }).isEnabled(), true);

    const urlOnlyPreview = await captureThroughUi('', 'https://www.linkedin.com/posts/example-fixture-123');
    assert.match(await urlOnlyPreview.innerText(), /Cargo pendiente.*Empresa pendiente.*No se puede leer esta publicación automáticamente/su);
    await page.getByTestId('opportunity-confirm-capture').click();
    assert.equal(await page.getByTestId('opportunity-detail').getByLabel('Estado').inputValue(), 'needs-review');

    const duplicatePreview = await captureThroughUi(`${scenarioA} Texto levemente actualizado.`, 'https://jobs.example.test/dotnet-jr');
    await duplicatePreview.getByText('Posible duplicado', { exact: true }).waitFor();
    assert.match(await duplicatePreview.innerText(), /Coincide la URL normalizada/u);
    assert.equal(await duplicatePreview.locator('select').inputValue(), 'keep');
    await page.waitForTimeout(800);
    const opportunitiesBeforeDuplicate = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]').find((workspace) => workspace.label === 'Postulaciones E2E')?.opportunities.length);
    await page.getByTestId('opportunity-confirm-capture').click();
    await page.waitForTimeout(700);
    const duplicateState = await page.evaluate(() => {
      const values = JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]').find((workspace) => workspace.label === 'Postulaciones E2E')?.opportunities ?? [];
      return { count: values.length, duplicateOf: values[0]?.duplicateOf, status: values[0]?.status };
    });
    assert.equal(duplicateState.count, opportunitiesBeforeDuplicate + 1);
    assert(duplicateState.duplicateOf);
    assert.equal(duplicateState.status, 'needs-review');

    await page.getByTestId('opportunity-backup-import').setInputFiles(path.join(projectRoot, 'examples', 'preset.example.json'));
    await page.getByRole('dialog', { name: 'Preset de CV detectado' }).waitFor();
    await page.getByText('Este archivo es un preset de CV. Podés cargarlo en el Editor para usarlo al comparar oportunidades.').waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await page.getByTestId('opportunity-backup-import').setInputFiles(path.join(projectRoot, 'examples', 'linkedin-workspace.example.json'));
    await page.getByText('Este archivo pertenece al Asistente LinkedIn. No se importó ningún workspace de Oportunidades.').waitFor();
    await page.getByTestId('opportunity-backup-import').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{invalid') });
    await page.getByText('El archivo contiene JSON inválido. No se importó ningún dato.').waitFor();
    await page.getByTestId('opportunity-backup-import').setInputFiles({ name: 'unknown.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"other"}') });
    await page.getByText('El archivo JSON no es un workspace ni un backup de Oportunidades compatible.').waitFor();

    const performanceWorkspace = structuredClone(opportunityFixture);
    performanceWorkspace.id = 'performance-50-opportunities';
    performanceWorkspace.label = 'Performance 50';
    performanceWorkspace.opportunities = Array.from({ length: 50 }, (_, index) => {
      const source = structuredClone(opportunityFixture.opportunities[index % opportunityFixture.opportunities.length]);
      source.id = `performance-opportunity-${index}`;
      source.title = `${source.title || 'Oportunidad'} ${index + 1}`;
      source.history = (source.history ?? []).map((entry, historyIndex) => ({ ...entry, id: `performance-history-${index}-${historyIndex}` }));
      return source;
    });
    const performanceStartedAt = performance.now();
    await page.getByTestId('opportunity-backup-import').setInputFiles({ name: 'performance-50.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(performanceWorkspace)) });
    await page.getByText('1 workspace(s) importado(s).').waitFor();
    await page.getByTestId('opportunity-workspace-select').selectOption({ label: 'Performance 50' });
    await page.getByTestId('opportunity-view-inbox').click();
    await page.getByTestId('opportunity-detail').waitFor();
    const performanceRenderMs = Math.round(performance.now() - performanceStartedAt);
    assert.equal(await page.locator('section[aria-label="Bandeja de oportunidades"] aside button').count(), 50);
    const filterStartedAt = performance.now();
    await page.getByPlaceholder('Buscar cargo, empresa o texto').fill('SQL');
    await page.waitForTimeout(50);
    const performanceFilterMs = Math.round(performance.now() - filterStartedAt);
    assert(performanceRenderMs < 5_000 && performanceFilterMs < 1_000);
    console.info(`E2E performance: 50 oportunidades ${performanceRenderMs} ms; filtro ${performanceFilterMs} ms`);
    await page.getByPlaceholder('Buscar cargo, empresa o texto').fill('');
    await page.getByTestId('opportunity-workspace-select').selectOption({ label: 'Postulaciones E2E' });

    await page.getByTestId('opportunity-view-inbox').click();
    await page.getByText('Analista Funcional Jr', { exact: true }).first().click();
    await page.getByTestId('opportunity-detail').getByRole('button', { name: 'Preparar postulación', exact: true }).click();
    await page.getByTestId('prepare-opportunity-pack').click();
    const appliedAndNextDialog = page.waitForEvent('dialog');
    const appliedAndNextClick = page.getByTestId('apply-and-next').click();
    await (await appliedAndNextDialog).accept();
    await appliedAndNextClick;
    await page.getByText(/Postulación marcada como aplicada\. Continuás con/u).waitFor();
    await page.waitForTimeout(800);
    const functionalApplied = await page.evaluate(() => {
      const workspaces = JSON.parse(localStorage.getItem('cv_builder_opportunity_workspaces_v1') ?? '[]');
      return workspaces.flatMap((workspace) => workspace.opportunities).find((item) => item.title === 'Analista Funcional Jr');
    });
    assert.equal(functionalApplied.status, 'applied');
    assert(functionalApplied.application.appliedAt);
    assert(functionalApplied.history.some((entry) => entry.nextStatus === 'applied'));

    const noCvContext = await browser.newContext({ viewport: { width: 1024, height: 900 } });
    const noCvPage = await noCvContext.newPage();
    await noCvPage.route('**/api/local-presets', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"presets":[]}' }));
    await noCvPage.route('**/api/local-opportunity-workspaces', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"workspaces":[]}' }));
    await noCvPage.goto(`${origin}/?view=opportunities`, { waitUntil: 'domcontentloaded' });
    await noCvPage.getByText('Primero cargá un CV desde el Editor.', { exact: true }).waitFor();
    await noCvPage.getByRole('button', { name: 'Ir al Editor de CV', exact: true }).click();
    const noCvWorkspaceId = await noCvPage.evaluate(() => localStorage.getItem('cv_builder_active_opportunity_workspace_v1'));
    const noCvImportDialog = noCvPage.waitForEvent('dialog');
    await noCvPage.getByTestId('import-local-presets-input').setInputFiles(path.join(projectRoot, 'examples', 'preset.example.json'));
    await (await noCvImportDialog).accept();
    const noCvLoadDialog = noCvPage.waitForEvent('dialog');
    const noCvLoadClick = noCvPage.getByTestId('load-local-preset').click();
    await (await noCvLoadDialog).accept();
    await noCvLoadClick;
    await noCvPage.getByTestId('show-opportunities').click();
    await noCvPage.getByTestId('opportunity-cv-context').waitFor();
    assert.equal(await noCvPage.evaluate(() => localStorage.getItem('cv_builder_active_opportunity_workspace_v1')), noCvWorkspaceId);
    await noCvContext.close();

    const corruptContext = await browser.newContext();
    await corruptContext.addInitScript(() => localStorage.setItem('cv_builder_opportunity_workspaces_v1', '{invalid'));
    const corruptPage = await corruptContext.newPage();
    await corruptPage.route('**/api/local-presets', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"presets":[]}' }));
    await corruptPage.route('**/api/local-opportunity-workspaces', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"workspaces":[]}' }));
    await corruptPage.goto(`${origin}/?view=opportunities`, { waitUntil: 'domcontentloaded' });
    await corruptPage.getByText(/Recuperación limitada:/u).waitFor();
    assert.equal(await corruptPage.getByRole('button', { name: 'Descargar datos problemáticos', exact: true }).count(), 1);
    assert.equal(await corruptPage.getByTestId('show-cv').count(), 1);
    await corruptContext.close();

    const renderErrorContext = await browser.newContext();
    await renderErrorContext.addInitScript(() => {
      Object.defineProperty(Crypto.prototype, 'randomUUID', { configurable: true, value() { throw new Error('Controlled opportunity render failure'); } });
    });
    const renderErrorPage = await renderErrorContext.newPage();
    await renderErrorPage.route('**/api/local-presets', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"presets":[]}' }));
    await renderErrorPage.route('**/api/local-opportunity-workspaces', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"workspaces":[]}' }));
    await renderErrorPage.goto(`${origin}/?view=opportunities`, { waitUntil: 'domcontentloaded' });
    await renderErrorPage.getByText('No se pudo mostrar Oportunidades', { exact: true }).waitFor();
    for (const label of ['Descargar recuperación', 'Restablecer solo Oportunidades', 'Volver al CV']) assert.equal(await renderErrorPage.getByRole('button', { name: label, exact: true }).count(), 1);
    assert.equal(await renderErrorPage.getByTestId('show-cv').count(), 1);
    await renderErrorContext.close();

    await page.getByTestId('opportunity-view-inbox').click();
    await page.evaluate(() => {
      window.__originalOpportunitySetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === 'cv_builder_opportunity_workspaces_v1') throw new DOMException('full', 'QuotaExceededError');
        return window.__originalOpportunitySetItem.call(this, key, value);
      };
    });
    await page.getByTestId('opportunity-detail').getByLabel('Notas').fill('Cambio conservado en memoria durante error de cuota.');
    await page.waitForTimeout(900);
    await page.getByText('No se pudo guardar Oportunidades. Exportá un backup antes de continuar.').waitFor();
    assert.equal(await page.getByTestId('opportunity-detail').getByLabel('Notas').inputValue(), 'Cambio conservado en memoria durante error de cuota.');
    assert.equal(await page.getByTestId('opportunity-backup').isEnabled(), true);
    await page.evaluate(() => { Storage.prototype.setItem = window.__originalOpportunitySetItem; });

    for (const viewport of [{ width: 1440, height: 1000 }, { width: 1024, height: 900 }, { width: 700, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      assert.equal(overflow, false, `Hay overflow horizontal en ${viewport.width}px.`);
      await page.screenshot({ path: path.join(screenshotDirectory, `opportunities-${viewport.width}.png`), fullPage: true });
    }
    assert.deepEqual(pageErrors, []);
    assert.equal(consoleErrors.filter((message) => /status of 500/u.test(message)).length, 1);
    assert.deepEqual(consoleErrors.filter((message) => !/status of 500/u.test(message)), []);
    assert.deepEqual(requestFailures, []);
  } finally {
    await page?.close();
    await context?.close();
    await browser?.close();
    await server.close();
  }
});
