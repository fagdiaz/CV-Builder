import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceFixturePath = path.join(projectRoot, 'examples', 'linkedin-workspace.example.json');
const cvFixturePath = path.join(projectRoot, 'examples', 'preset.example.json');
const workspaceFixture = JSON.parse(await readFile(workspaceFixturePath, 'utf8'));
const cvFixture = JSON.parse(await readFile(cvFixturePath, 'utf8'));

const launchBrowser = async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.trim();
  if (executablePath) return chromium.launch({ headless: true, executablePath });
  try {
    return await chromium.launch({ headless: true, channel: 'chrome' });
  } catch {
    return chromium.launch({ headless: true, channel: 'msedge' });
  }
};

test('valida el dominio y el flujo local del asistente LinkedIn', { timeout: 120_000 }, async () => {
  execFileSync('git', ['check-ignore', '-q', 'linkedin.local/private-profile.json'], { cwd: projectRoot });
  assert.throws(() => execFileSync('git', ['check-ignore', '-q', 'linkedin.local/.gitkeep'], { cwd: projectRoot }));

  const server = await createServer({
    root: projectRoot,
    server: { host: '::1', port: 0, strictPort: false },
    logLevel: 'error',
  });
  let browser;
  let context;
  let page;
  try {
    await server.listen();
    const address = server.httpServer?.address();
    assert(address && typeof address !== 'string');
    const origin = `http://[::1]:${address.port}`;
    const localFiles = await server.ssrLoadModule('/scripts/localJsonFiles.ts');
    assert.equal(localFiles.isLoopbackAddress('127.0.0.1'), true);
    assert.equal(localFiles.isLoopbackAddress('::1'), true);
    assert.equal(localFiles.isLoopbackAddress('::ffff:127.0.0.1'), true);
    assert.equal(localFiles.isLoopbackAddress('192.168.1.20'), false);
    assert.equal(localFiles.isAllowedLocalHost('localhost:5173'), true);
    assert.equal(localFiles.isAllowedLocalHost('127.0.0.1:65535'), true);
    assert.equal(localFiles.isAllowedLocalHost('[::1]:5173'), true);
    assert.equal(localFiles.isAllowedLocalHost('localhost.evil.example'), false);
    assert.equal(localFiles.isAllowedLocalHost('127.0.0.1:99999'), false);
    assert.equal(localFiles.validatePrivateJsonRequest({ remoteAddress: '::1', host: `[::1]:${address.port}`, origin }), true);
    assert.equal(localFiles.validatePrivateJsonRequest({ remoteAddress: '::1', host: `[::1]:${address.port}`, origin: 'https://evil.example' }), false);
    assert.equal(localFiles.validatePrivateJsonRequest({ remoteAddress: '203.0.113.10', host: `[::1]:${address.port}` }), false);
    assert.equal(localFiles.validatePrivateJsonRequest({ remoteAddress: '::1', host: 'linkedin.local.evil' }), false);

    const adversarialRoot = await mkdtemp(path.join(tmpdir(), 'cv-linkedin-private-'));
    const privateDirectory = path.join(adversarialRoot, 'linkedin.local');
    const outsideFile = path.join(adversarialRoot, 'outside.json');
    try {
      await mkdir(privateDirectory);
      await writeFile(path.join(privateDirectory, 'b.json'), JSON.stringify({ label: 'B' }));
      await writeFile(path.join(privateDirectory, 'a.JSON'), JSON.stringify({ label: 'A' }));
      await writeFile(path.join(privateDirectory, '.hidden.json'), JSON.stringify({ label: 'Hidden' }));
      await writeFile(path.join(privateDirectory, 'fake.json.exe'), JSON.stringify({ label: 'Fake' }));
      await writeFile(path.join(privateDirectory, 'corrupt.json'), '{broken');
      await writeFile(path.join(privateDirectory, '..%2fsecret.json'), '{broken');
      await writeFile(path.join(privateDirectory, 'large.json'), Buffer.alloc(2 * 1024 * 1024 + 1, 65));
      await mkdir(path.join(privateDirectory, 'directory.json'));
      await writeFile(outsideFile, JSON.stringify({ label: 'Outside' }));
      let symlinkCreated = false;
      try {
        await symlink(outsideFile, path.join(privateDirectory, 'outside-link.json'), 'file');
        symlinkCreated = true;
      } catch (error) {
        assert(['EPERM', 'EACCES', 'UNKNOWN'].includes(error?.code), `Fallo inesperado al crear symlink: ${error?.code}`);
      }
      const privateValues = await localFiles.readPrivateJsonDirectory(adversarialRoot, {
        directoryName: 'linkedin.local', maxFileBytes: 2 * 1024 * 1024, maxFiles: 50,
      });
      assert.deepEqual(privateValues.map((item) => item.label), ['A', 'B']);
      assert(!privateValues.some((item) => item.label === 'Outside'));
      if (symlinkCreated) assert.equal(privateValues.length, 2);
      const limitedValues = await localFiles.readPrivateJsonDirectory(adversarialRoot, {
        directoryName: 'linkedin.local', maxFileBytes: 2 * 1024 * 1024, maxFiles: 1,
      });
      assert.deepEqual(limitedValues.map((item) => item.label), ['A']);
    } finally {
      await rm(adversarialRoot, { recursive: true, force: true });
    }
    browser = await launchBrowser();
    context = await browser.newContext({ acceptDownloads: true });
    page = await context.newPage();
    page.on('pageerror', (error) => process.stderr.write(`LinkedIn E2E page error: ${error.message}\n`));
    await page.goto(origin, { waitUntil: 'domcontentloaded' });

    const domainAudit = await page.evaluate(async ({ fixture, cv }) => {
      const schema = await import('/src/features/linkedin/model/schema.ts');
      const adapter = await import('/src/features/linkedin/utils/cvAdapter.ts');
      const diff = await import('/src/features/linkedin/utils/diff.ts');
      const alignment = await import('/src/features/linkedin/utils/alignment.ts');
      const domain = await import('/src/features/linkedin/model/workspace.ts');
      const clipboard = await import('/src/features/linkedin/services/clipboard.ts');
      const exports = await import('/src/features/linkedin/utils/exports.ts');
      const storage = await import('/src/features/linkedin/services/storage.ts');

      const parsed = schema.parseLinkedInWorkspace(fixture);
      const withUnknownFields = schema.sanitizeLinkedInWorkspace({
        ...fixture,
        unknownRoot: 'discarded',
        profileUrl: 'javascript:alert(1)',
        current: { ...fixture.current, profileUrl: 'javascript:alert(1)' },
        draft: {
          ...fixture.draft,
          profileUrl: 'javascript:alert(1)',
          unknownNested: 'discarded',
          about: { ...fixture.draft.about, text: 'Árbol, integración y documentación.' },
          skills: Array.from({ length: 230 }, (_, index) => ({ id: 'duplicate', name: `Skill ${index}` })),
        },
      });
      let invalidJson = false;
      let futureVersion = false;
      let invalidRoot = false;
      let cvPresetRejected = false;
      let emptyDraftRejected = false;
      let duplicateEntityIds = false;
      let excessiveEntities = false;
      try { schema.parseLinkedInWorkspace('{invalid'); } catch { invalidJson = true; }
      try { schema.parseLinkedInWorkspace({ ...fixture, version: 99 }); } catch { futureVersion = true; }
      try { schema.parseLinkedInWorkspace({}); } catch { invalidRoot = true; }
      try { schema.parseLinkedInWorkspace(cv); } catch { cvPresetRejected = true; }
      try { schema.parseLinkedInWorkspace({ ...fixture, draft: schema.createEmptyLinkedInProfile() }); } catch { emptyDraftRejected = true; }
      try {
        schema.parseLinkedInWorkspace({
          ...fixture,
          draft: { ...fixture.draft, skills: [{ ...fixture.draft.skills[0], id: 'Same ID' }, { ...fixture.draft.skills[0], id: 'same-id' }] },
        });
      } catch { duplicateEntityIds = true; }
      try {
        schema.parseLinkedInWorkspace({
          ...fixture,
          draft: { ...fixture.draft, skills: Array.from({ length: 201 }, (_, index) => ({ ...fixture.draft.skills[0], id: `skill-${index}` })) },
        });
      } catch { excessiveEntities = true; }
      const migrated = schema.parseLinkedInWorkspace({ ...fixture, version: 0, snapshot: fixture.current, proposal: fixture.draft });

      const pollutionPayload = JSON.parse(JSON.stringify(fixture));
      pollutionPayload.current = JSON.parse('{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"prototype":{"polluted":"yes"}}');
      schema.parseLinkedInWorkspace(pollutionPayload);
      const prototypeClean = Object.prototype.polluted === undefined && ({}).polluted === undefined;

      const urlAudit = {
        validLinkedIn: schema.safeLinkedInProfileUrl('https://www.linkedin.com/in/example-profile'),
        linkedInWithPort: schema.safeLinkedInProfileUrl('https://www.linkedin.com:444/in/example-profile'),
        linkedInCredentials: schema.safeLinkedInProfileUrl('https://user:pass@www.linkedin.com/in/example-profile'),
        linkedInSuffixAttack: schema.safeLinkedInProfileUrl('https://linkedin.com.example.test/in/profile'),
        linkedInFake: schema.safeLinkedInProfileUrl('https://falso-linkedin.com/in/profile'),
        linkedInUnicode: schema.safeLinkedInProfileUrl('https://lіnkedin.com/in/profile'),
        executable: schema.safeHttpUrl('javascript:alert(1)'),
        data: schema.safeHttpUrl('data:text/plain,hello'),
        file: schema.safeHttpUrl('file:///tmp/private'),
        credentials: schema.safeHttpUrl('https://user:pass@example.com/resource'),
        externalHttp: schema.safeHttpUrl('http://example.com/resource'),
        localHttp: schema.safeHttpUrl('http://localhost:5173/resource'),
        controls: schema.safeHttpUrl('https://example.com/\nresource'),
        nonProfileWarning: schema.linkedInProfileUrlWarning('https://www.linkedin.com/company/example'),
      };

      const beforeCV = JSON.stringify(cv.data);
      const generated = adapter.createWorkspaceFromCV(cv.data, {
        label: 'Workspace generado',
        targetRole: 'Backend Junior',
        profileUrl: 'https://www.linkedin.com/in/example-generated-fixture-000000',
      });
      const cvSkills = new Set(cv.data.skills.filter((item) => !item.hidden).map((item) => item.name));
      const noInventedSkills = generated.draft.skills.every((item) => cvSkills.has(item.name));
      const profileChanges = diff.compareLinkedInProfiles(parsed.current, parsed.draft);
      const whitespaceOnlyChanges = diff.compareLinkedInProfiles(parsed.draft, {
        ...parsed.draft,
        headline: { ...parsed.draft.headline, text: `  ${parsed.draft.headline.text.replace(/\s+/gu, '   ')}  ` },
      });
      const reordered = diff.compareLinkedInProfiles(parsed.draft, {
        ...parsed.draft,
        skills: [...parsed.draft.skills].reverse(),
      }).some((item) => item.type === 'reordered');
      const wordTokens = diff.diffWords('API local estable', 'API local segura y estable');

      const educationId = generated.draft.education[0]?.id;
      const unsupportedSkill = {
        id: 'skill-unsupported', name: 'Tecnología no respaldada', category: 'primary', priority: 999,
        declaredLevel: '', evidenceIds: [], origin: '', visible: true, projectIds: [], experienceIds: [],
        educationIds: [], updateStatus: 'pending',
      };
      const contradictory = {
        ...generated,
        draft: {
          ...generated.draft,
          education: generated.draft.education.map((item) => item.id === educationId ? { ...item, status: 'graduated' } : item),
          skills: [...generated.draft.skills, unsupportedSkill],
        },
      };
      const findings = alignment.auditLinkedInAlignment(cv.data, contradictory);

      const headlineStep = generated.steps.find((item) => item.section === 'headline');
      const aboutBefore = generated.current.about.text;
      const copied = domain.updateWorkspaceStep(generated, headlineStep.id, 'copied');
      const applied = domain.updateWorkspaceStep(copied, headlineStep.id, 'applied');
      const synchronized = domain.takeAppliedDraftAsCurrent(applied);

      const currentForPartialSync = structuredClone(generated.draft);
      currentForPartialSync.name = 'Nombre actual preservado';
      currentForPartialSync.location = 'Ubicación actual preservada';
      currentForPartialSync.about.text = 'Acerca de actual';
      const firstExperience = generated.draft.experience[0];
      const secondExperience = generated.draft.experience[1];
      const newExperience = firstExperience ? { ...firstExperience, id: 'experience-new', title: 'Experiencia nueva', proposedDescription: 'Nueva descripción' } : undefined;
      const draftForPartialSync = structuredClone(generated.draft);
      if (draftForPartialSync.experience[0]) draftForPartialSync.experience[0].proposedDescription = 'Descripción aplicada';
      if (secondExperience) draftForPartialSync.experience = draftForPartialSync.experience.filter((item) => item.id !== secondExperience.id);
      if (newExperience) draftForPartialSync.experience.push(newExperience);
      const partialSteps = generated.steps.map((step) => ({
        ...step,
        status: step.section === 'headline' || (step.section === 'experience' && step.entityId === firstExperience?.id)
          ? 'applied'
          : step.section === 'about'
            ? 'copied'
            : step.section === 'projects' || step.section === 'skills'
              ? 'skipped'
              : 'pending',
      }));
      if (newExperience) partialSteps.push({ id: 'step-new-experience', section: 'experience', entityId: newExperience.id, label: 'Nueva experiencia', status: 'applied', lastCopiedAt: '', appliedAt: new Date().toISOString(), skippedAt: '', notes: '' });
      partialSteps.push({ id: 'step-invalid-entity', section: 'experience', entityId: 'missing-entity', label: 'Entidad inexistente', status: 'applied', lastCopiedAt: '', appliedAt: new Date().toISOString(), skippedAt: '', notes: '' });
      const partialWorkspace = schema.sanitizeLinkedInWorkspace({ ...generated, current: currentForPartialSync, draft: draftForPartialSync, steps: partialSteps });
      const cvBeforePartialSync = JSON.stringify(cv.data);
      const partialSynchronized = domain.takeAppliedDraftAsCurrent(partialWorkspace);
      const partialSyncAudit = {
        preservedName: partialSynchronized.current.name,
        preservedLocation: partialSynchronized.current.location,
        preservedAbout: partialSynchronized.current.about.text,
        firstExperience: partialSynchronized.current.experience.find((item) => item.id === firstExperience?.id)?.proposedDescription,
        preservedRemovedPending: secondExperience ? partialSynchronized.current.experience.some((item) => item.id === secondExperience.id) : true,
        appendedApplied: newExperience ? partialSynchronized.current.experience.some((item) => item.id === newExperience.id) : true,
        ignoredInvalidHistory: !partialSynchronized.history.some((entry) => entry.entityId.includes('missing-entity')),
        skillsUnchanged: JSON.stringify(partialSynchronized.current.skills) === JSON.stringify(currentForPartialSync.skills),
        cvUnchanged: JSON.stringify(cv.data) === cvBeforePartialSync,
        headlineVerified: partialSynchronized.snapshotVerification.headline,
        experienceVerified: partialSynchronized.snapshotVerification.experience,
      };

      let retained = { ...generated, settings: { ...generated.settings, historyLimit: 20 } };
      for (let index = 0; index < 35; index += 1) {
        retained = domain.appendWorkspaceHistory(retained, { section: 'headline', entityId: '', previousText: `${index}`, nextText: `${index + 1}`, reason: 'Prueba de retención', source: 'Test', status: 'ready' });
      }

      const exportWorkspace = structuredClone(generated);
      exportWorkspace.draft.about.text = '<script>alert(1)</script> Texto seguro';
      exportWorkspace.draft.projects.forEach((project, index) => { project.order = exportWorkspace.draft.projects.length - index; });
      const exportBefore = JSON.stringify(exportWorkspace.draft);
      const markdown = exports.buildLinkedInMarkdown(exportWorkspace, []);
      const backup = exports.buildLinkedInBackup([exportWorkspace]);
      const roundTrip = schema.parseLinkedInWorkspaceList(backup)[0];

      const invalidMetadata = schema.sanitizeLinkedInWorkspace({
        ...fixture,
        createdAt: 'not-a-date',
        updatedAt: '2026-99-99',
        steps: [{ ...fixture.steps[0], status: 'unknown', appliedAt: 'invalid' }],
        history: [{ id: 'history-invalid', createdAt: 'invalid', section: 'unknown', status: 'unknown' }],
        draft: {
          ...fixture.draft,
          posts: [{ id: 'post-invalid', type: 'unknown', internalTitle: 'Prueba', body: 'Texto', status: 'unknown', plannedAt: '2026-99-99' }],
        },
      });

      const storageKey = storage.LINKEDIN_WORKSPACES_STORAGE_KEY;
      localStorage.removeItem(storageKey);
      const missingStorageCount = storage.loadLinkedInWorkspaces().length;
      localStorage.setItem(storageKey, '{invalid');
      let corruptStorageCode = '';
      try { storage.loadLinkedInWorkspaces(); } catch (error) { corruptStorageCode = error.code; }
      localStorage.setItem(storageKey, JSON.stringify([fixture]));
      const storageBeforeQuota = localStorage.getItem(storageKey);
      const originalSetItem = Storage.prototype.setItem;
      let quotaCode = '';
      Storage.prototype.setItem = function quotaSetItem(key, value) {
        if (key === storageKey) throw new DOMException('full', 'QuotaExceededError');
        return originalSetItem.call(this, key, value);
      };
      try { storage.saveLinkedInWorkspaces([generated]); } catch (error) { quotaCode = error.code; }
      Storage.prototype.setItem = originalSetItem;
      const storagePreservedAfterQuota = localStorage.getItem(storageKey) === storageBeforeQuota;

      const originalCreateObjectURL = URL.createObjectURL;
      const originalRevokeObjectURL = URL.revokeObjectURL;
      const originalAnchorClick = HTMLAnchorElement.prototype.click;
      let revokedDownloadUrl = '';
      let downloadedFilename = '';
      URL.createObjectURL = () => 'blob:linkedin-download-test';
      URL.revokeObjectURL = (url) => { revokedDownloadUrl = String(url); };
      HTMLAnchorElement.prototype.click = function downloadClick() { downloadedFilename = this.download; };
      const safeFilename = storage.safeDownloadFilename('../perfil\\privado?:*.json');
      const downloadSucceeded = storage.downloadLocalFile('../perfil\\privado?:*.json', 'contenido', 'text/plain;charset=utf-8');
      await new Promise((resolve) => window.setTimeout(resolve, 10));
      const downloadNodesRemaining = document.querySelectorAll('a[download]').length;
      HTMLAnchorElement.prototype.click = () => { throw new Error('download blocked'); };
      const failedDownload = storage.downloadLocalFile('backup.json', '{}', 'application/json');
      await new Promise((resolve) => window.setTimeout(resolve, 10));
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      HTMLAnchorElement.prototype.click = originalAnchorClick;

      const focusButton = document.createElement('button');
      focusButton.id = 'clipboard-focus-test';
      document.body.appendChild(focusButton);
      focusButton.focus();

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async () => { throw new Error('blocked'); } },
      });
      let fallbackValue = '';
      document.execCommand = () => { fallbackValue = document.activeElement?.value ?? ''; return true; };
      const fallbackCopy = await clipboard.copyLinkedInText('Texto Unicode\nÁrbol');
      const fallbackFocusRestored = document.activeElement === focusButton;
      const fallbackNodesRemaining = document.querySelectorAll('textarea[aria-hidden="true"]').length;
      document.execCommand = () => false;
      const failedFallback = await clipboard.copyLinkedInText('Texto bloqueado');
      const emptyCopy = await clipboard.copyLinkedInText('   ');
      focusButton.remove();
      const originalOpen = window.open;
      window.open = () => null;
      const blockedPopup = clipboard.openLinkedInProfile('https://www.linkedin.com/in/example-fixture-profile-000000');
      const unsafePopup = clipboard.openLinkedInProfile('javascript:alert(1)');
      window.open = originalOpen;

      return {
        parsedVersion: parsed.version,
        unknownRoot: Object.hasOwn(withUnknownFields, 'unknownRoot'),
        unknownNested: Object.hasOwn(withUnknownFields.draft, 'unknownNested'),
        sanitizedUrl: withUnknownFields.profileUrl,
        skillCount: withUnknownFields.draft.skills.length,
        uniqueSkillIds: new Set(withUnknownFields.draft.skills.map((item) => item.id)).size,
        unicode: withUnknownFields.draft.about.text,
        invalidJson,
        futureVersion,
        migratedVersion: migrated.version,
        invalidRoot,
        cvPresetRejected,
        emptyDraftRejected,
        duplicateEntityIds,
        excessiveEntities,
        prototypeClean,
        urlAudit,
        cvUnchanged: JSON.stringify(cv.data) === beforeCV,
        generatedCurrentExperiences: generated.current.experience.length,
        generatedDraftExperiences: generated.draft.experience.length,
        noInventedSkills,
        hasAdded: profileChanges.some((item) => item.type === 'added'),
        hasModified: profileChanges.some((item) => item.type === 'modified'),
        whitespaceOnlyChanges: whitespaceOnlyChanges.length,
        reordered,
        wordAdded: wordTokens.some((item) => item.type === 'added'),
        educationContradiction: findings.some((item) => item.section === 'education' && item.severity === 'error'),
        unsupportedSkill: findings.some((item) => item.id.includes('unsupported')),
        copiedStatus: copied.steps.find((item) => item.id === headlineStep.id)?.status,
        copiedAppliedAt: copied.steps.find((item) => item.id === headlineStep.id)?.appliedAt,
        appliedAt: applied.steps.find((item) => item.id === headlineStep.id)?.appliedAt,
        synchronizedHeadline: synchronized.current.headline.text,
        draftHeadline: generated.draft.headline.text,
        synchronizedAboutUnchanged: synchronized.current.about.text === aboutBefore,
        fallbackCopy,
        fallbackValue,
        fallbackFocusRestored,
        fallbackNodesRemaining,
        failedFallback,
        emptyCopy,
        blockedPopup,
        unsafePopup,
        partialSyncAudit,
        retainedHistory: retained.history.length,
        exportUnchanged: JSON.stringify(exportWorkspace.draft) === exportBefore,
        markdownEscaped: markdown.includes('&lt;script&gt;') && !markdown.includes('<script>'),
        roundTripEquivalent: JSON.stringify(roundTrip) === JSON.stringify(schema.sanitizeLinkedInWorkspace(exportWorkspace)),
        invalidMetadata: {
          createdAtValid: !Number.isNaN(Date.parse(invalidMetadata.createdAt)),
          updatedAtValid: !Number.isNaN(Date.parse(invalidMetadata.updatedAt)),
          stepStatus: invalidMetadata.steps[0]?.status,
          stepAppliedAt: invalidMetadata.steps[0]?.appliedAt,
          historyCreatedAt: invalidMetadata.history[0]?.createdAt,
          historySection: invalidMetadata.history[0]?.section,
          historyStatus: invalidMetadata.history[0]?.status,
          postType: invalidMetadata.draft.posts[0]?.type,
          postStatus: invalidMetadata.draft.posts[0]?.status,
          postPlannedAt: invalidMetadata.draft.posts[0]?.plannedAt,
        },
        missingStorageCount,
        corruptStorageCode,
        quotaCode,
        storagePreservedAfterQuota,
        safeFilename,
        downloadSucceeded,
        downloadedFilename,
        revokedDownloadUrl,
        downloadNodesRemaining,
        failedDownload,
      };
    }, { fixture: workspaceFixture, cv: cvFixture });

    assert.equal(domainAudit.parsedVersion, 2);
    assert.equal(domainAudit.unknownRoot, false);
    assert.equal(domainAudit.unknownNested, false);
    assert.equal(domainAudit.sanitizedUrl, '');
    assert.equal(domainAudit.skillCount, 200);
    assert.equal(domainAudit.uniqueSkillIds, 200);
    assert.match(domainAudit.unicode, /Árbol/u);
    assert.equal(domainAudit.invalidJson, true);
    assert.equal(domainAudit.futureVersion, true);
    assert.equal(domainAudit.migratedVersion, 2);
    assert.equal(domainAudit.invalidRoot, true);
    assert.equal(domainAudit.cvPresetRejected, true);
    assert.equal(domainAudit.emptyDraftRejected, true);
    assert.equal(domainAudit.duplicateEntityIds, true);
    assert.equal(domainAudit.excessiveEntities, true);
    assert.equal(domainAudit.prototypeClean, true);
    assert.match(domainAudit.urlAudit.validLinkedIn, /^https:\/\/www\.linkedin\.com\/in\//u);
    assert.equal(domainAudit.urlAudit.linkedInWithPort, '');
    assert.equal(domainAudit.urlAudit.linkedInCredentials, '');
    assert.equal(domainAudit.urlAudit.linkedInSuffixAttack, '');
    assert.equal(domainAudit.urlAudit.linkedInFake, '');
    assert.equal(domainAudit.urlAudit.linkedInUnicode, '');
    assert.equal(domainAudit.urlAudit.executable, '');
    assert.equal(domainAudit.urlAudit.data, '');
    assert.equal(domainAudit.urlAudit.file, '');
    assert.equal(domainAudit.urlAudit.credentials, '');
    assert.equal(domainAudit.urlAudit.externalHttp, '');
    assert.match(domainAudit.urlAudit.localHttp, /^http:\/\/localhost:5173/u);
    assert.equal(domainAudit.urlAudit.controls, '');
    assert.match(domainAudit.urlAudit.nonProfileWarning, /perfil personal/u);
    assert.equal(domainAudit.cvUnchanged, true);
    assert.equal(domainAudit.generatedCurrentExperiences, 0);
    assert(domainAudit.generatedDraftExperiences > 0);
    assert.equal(domainAudit.noInventedSkills, true);
    assert.equal(domainAudit.hasAdded, true);
    assert.equal(domainAudit.hasModified, true);
    assert.equal(domainAudit.whitespaceOnlyChanges, 0);
    assert.equal(domainAudit.reordered, true);
    assert.equal(domainAudit.wordAdded, true);
    assert.equal(domainAudit.educationContradiction, true);
    assert.equal(domainAudit.unsupportedSkill, true);
    assert.equal(domainAudit.copiedStatus, 'copied');
    assert.equal(domainAudit.copiedAppliedAt, '');
    assert(domainAudit.appliedAt);
    assert.equal(domainAudit.synchronizedHeadline, domainAudit.draftHeadline);
    assert.equal(domainAudit.synchronizedAboutUnchanged, true);
    assert.deepEqual(domainAudit.fallbackCopy, { ok: true, method: 'fallback' });
    assert.equal(domainAudit.fallbackValue, 'Texto Unicode\nÁrbol');
    assert.equal(domainAudit.fallbackFocusRestored, true);
    assert.equal(domainAudit.fallbackNodesRemaining, 0);
    assert.equal(domainAudit.failedFallback.ok, false);
    assert.equal(domainAudit.emptyCopy.ok, false);
    assert.equal(domainAudit.blockedPopup.ok, false);
    assert.equal(domainAudit.unsafePopup.ok, false);
    assert.equal(domainAudit.partialSyncAudit.preservedName, 'Nombre actual preservado');
    assert.equal(domainAudit.partialSyncAudit.preservedLocation, 'Ubicación actual preservada');
    assert.equal(domainAudit.partialSyncAudit.preservedAbout, 'Acerca de actual');
    assert.equal(domainAudit.partialSyncAudit.firstExperience, 'Descripción aplicada');
    assert.equal(domainAudit.partialSyncAudit.preservedRemovedPending, true);
    assert.equal(domainAudit.partialSyncAudit.appendedApplied, true);
    assert.equal(domainAudit.partialSyncAudit.ignoredInvalidHistory, true);
    assert.equal(domainAudit.partialSyncAudit.skillsUnchanged, true);
    assert.equal(domainAudit.partialSyncAudit.cvUnchanged, true);
    assert.equal(domainAudit.partialSyncAudit.headlineVerified, 'verified');
    assert.equal(domainAudit.partialSyncAudit.experienceVerified, 'verified');
    assert.equal(domainAudit.retainedHistory, 20);
    assert.equal(domainAudit.exportUnchanged, true);
    assert.equal(domainAudit.markdownEscaped, true);
    assert.equal(domainAudit.roundTripEquivalent, true);
    assert.deepEqual(domainAudit.invalidMetadata, {
      createdAtValid: true,
      updatedAtValid: true,
      stepStatus: 'pending',
      stepAppliedAt: '',
      historyCreatedAt: new Date(0).toISOString(),
      historySection: 'alignment',
      historyStatus: 'pending',
      postType: 'learning',
      postStatus: 'draft',
      postPlannedAt: '',
    });
    assert.equal(domainAudit.missingStorageCount, 0);
    assert.equal(domainAudit.corruptStorageCode, 'workspace-corrupt');
    assert.equal(domainAudit.quotaCode, 'quota');
    assert.equal(domainAudit.storagePreservedAfterQuota, true);
    assert.equal(domainAudit.safeFilename, 'perfil-privado-.json');
    assert.equal(domainAudit.downloadSucceeded, true);
    assert.equal(domainAudit.downloadedFilename, 'perfil-privado-.json');
    assert.equal(domainAudit.revokedDownloadUrl, 'blob:linkedin-download-test');
    assert.equal(domainAudit.downloadNodesRemaining, 0);
    assert.equal(domainAudit.failedDownload, false);

    const localEndpoint = await page.request.get(`${origin}/api/local-linkedin-workspaces`);
    assert.equal(localEndpoint.status(), 200);
    assert.match(localEndpoint.headers()['cache-control'] ?? '', /no-store/i);
    assert.match(localEndpoint.headers()['content-type'] ?? '', /^application\/json; charset=utf-8/u);
    assert.equal(localEndpoint.headers()['x-content-type-options'], 'nosniff');
    assert.equal(localEndpoint.headers()['cross-origin-resource-policy'], 'same-origin');
    assert.equal(localEndpoint.headers()['access-control-allow-origin'], undefined);
    const postEndpoint = await page.request.post(`${origin}/api/local-linkedin-workspaces`);
    assert.equal(postEndpoint.status(), 405);
    assert.match(postEndpoint.headers()['cache-control'] ?? '', /no-store/i);
    assert.match(postEndpoint.headers()['content-type'] ?? '', /^application\/json; charset=utf-8/u);
    assert.equal((await postEndpoint.json()).error, 'Método no permitido.');
    const crossOriginEndpoint = await page.request.get(`${origin}/api/local-linkedin-workspaces`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(crossOriginEndpoint.status(), 403);
    assert.doesNotMatch(await crossOriginEndpoint.text(), /[A-Z]:\\|\/Users\//u);
    const crossSiteEndpoint = await page.request.get(`${origin}/api/local-linkedin-workspaces`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    assert.equal(crossSiteEndpoint.status(), 403);
    const encodedTraversal = await page.request.get(`${origin}/api/%2e%2e/local-linkedin-workspaces`);
    assert(!((encodedTraversal.headers()['content-type'] ?? '').startsWith('application/json') && (await encodedTraversal.text()).includes('workspaces')));

    const creationContext = await browser.newContext({ acceptDownloads: true });
    const creationPage = await creationContext.newPage();
    const creationPageErrors = [];
    creationPage.on('pageerror', (error) => creationPageErrors.push(error.message));
    creationPage.on('dialog', (dialog) => dialog.accept());
    try {
      await creationPage.goto(origin, { waitUntil: 'domcontentloaded' });
      await creationPage.getByTestId('import-local-presets-input').setInputFiles(cvFixturePath);
      await creationPage.getByTestId('local-preset-select').selectOption(cvFixture.id);
      await creationPage.getByTestId('load-local-preset').click();
      assert.equal(await creationPage.getByLabel('Nombre Completo').inputValue(), cvFixture.data.personalInfo.name);
      await creationPage.getByTestId('show-linkedin').click();
      await creationPage.getByTestId('linkedin-workspace').waitFor();
      await creationPage.getByTestId('linkedin-create-toggle').click();
      await assert.doesNotReject(() => creationPage.getByRole('dialog', { name: 'Crear workspace desde el CV' }).waitFor());
      const creationDescription = await creationPage.getByRole('dialog', { name: 'Crear workspace desde el CV' }).innerText();
      assert.match(creationDescription, new RegExp(cvFixture.label, 'u'));
      assert.match(creationDescription, /experiencia\(s\).*formación\(es\).*proyecto\(s\).*aptitud\(es\)/u);
      await creationPage.getByRole('button', { name: 'Crear workspace', exact: true }).click();
      await creationPage.getByTestId('linkedin-profile-url').waitFor();
      const createdWorkspace = await creationPage.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
      assert(createdWorkspace.id);
      assert.equal(await creationPage.getByTestId('linkedin-workspace-select').inputValue(), createdWorkspace.id);
      assert(createdWorkspace.draft.headline.text);
      assert(createdWorkspace.draft.about.text);
      assert(createdWorkspace.draft.experience.length > 0);
      assert(createdWorkspace.draft.education.length > 0);
      assert(createdWorkspace.draft.projects.length > 0);
      assert(createdWorkspace.draft.skills.length > 0);
      assert(createdWorkspace.steps.length > 0);
      assert.equal(await creationPage.locator('#linkedin-headline').inputValue(), createdWorkspace.draft.headline.text);
      for (const sectionLabel of ['Acerca de', 'Experiencia', 'Formación', 'Proyectos', 'Aptitudes']) {
        assert.equal(await creationPage.getByRole('button', { name: sectionLabel, exact: true }).count(), 1);
      }
      assert.equal(await creationPage.getByTestId('linkedin-view-wizard').count(), 1);
      assert.equal(await creationPage.getByRole('button', { name: 'Importar workspace o backup LinkedIn', exact: true }).count(), 1);
      await assert.doesNotReject(() => creationPage.getByText('Acepta archivos exportados por el Asistente LinkedIn. Para usar un CV como fuente, utilizá Crear desde CV.', { exact: true }).waitFor());

      const validProfileUrl = 'https://www.linkedin.com/in/perfil-ficticio';
      await creationPage.getByTestId('linkedin-profile-url').fill(validProfileUrl);
      await creationPage.getByTestId('linkedin-save-profile-url').click();
      await assert.doesNotReject(() => creationPage.getByRole('status').filter({ hasText: /URL del perfil guardada/u }).waitFor());
      assert.equal(await creationPage.locator('#linkedin-headline').inputValue(), createdWorkspace.draft.headline.text);
      await creationPage.getByTestId('linkedin-profile-url').fill('javascript:alert(1)');
      await creationPage.getByTestId('linkedin-save-profile-url').click();
      await assert.doesNotReject(() => creationPage.getByRole('alert').filter({ hasText: /URL debe ser HTTPS/u }).waitFor());
      assert.equal(await creationPage.locator('#linkedin-headline').inputValue(), createdWorkspace.draft.headline.text);
      assert.equal((await creationPage.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0])).profileUrl, validProfileUrl);

      await creationPage.reload({ waitUntil: 'domcontentloaded' });
      await creationPage.getByTestId('linkedin-profile-url').waitFor();
      assert.equal(await creationPage.getByTestId('linkedin-profile-url').inputValue(), validProfileUrl);
      assert.equal(await creationPage.locator('#linkedin-headline').inputValue(), createdWorkspace.draft.headline.text);

      const beforePresetImport = await creationPage.getByTestId('linkedin-workspace-select').locator('option').count();
      await creationPage.getByTestId('linkedin-import-input').setInputFiles(cvFixturePath);
      await assert.doesNotReject(() => creationPage.getByRole('dialog', { name: 'Este archivo es un preset de CV, no un workspace LinkedIn' }).waitFor());
      assert.equal(await creationPage.getByTestId('linkedin-workspace-select').locator('option').count(), beforePresetImport);
      await creationPage.getByRole('button', { name: 'Crear workspace desde este CV', exact: true }).click();
      await creationPage.waitForTimeout(300);
      const afterPresetWorkspace = await creationPage.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
      assert(afterPresetWorkspace.draft.headline.text);
      assert(afterPresetWorkspace.draft.about.text);
      assert(afterPresetWorkspace.draft.experience.length > 0);
      assert(afterPresetWorkspace.draft.education.length > 0);
      assert(afterPresetWorkspace.draft.projects.length > 0);
      assert(afterPresetWorkspace.draft.skills.length > 0);

      await creationPage.getByTestId('linkedin-import-input').setInputFiles({
        name: 'desconocido.json', mimeType: 'application/json', buffer: Buffer.from('{"foo":"bar"}'),
      });
      await assert.doesNotReject(() => creationPage.getByRole('alert').filter({ hasText: /No se importó ningún workspace/u }).waitFor());
      assert.equal(await creationPage.getByTestId('linkedin-workspace').count(), 1);
      assert.deepEqual(creationPageErrors, []);
    } finally {
      await creationPage.close();
      await creationContext.close();
    }

    const recoveryContext = await browser.newContext({ acceptDownloads: true });
    await recoveryContext.addInitScript(({ cv, validWorkspace }) => {
      localStorage.setItem('cv_builder_current_cv', JSON.stringify(cv));
      localStorage.setItem('cv_builder_local_presets', JSON.stringify([{ version: 1, id: 'preserved-preset', label: 'Preservado', data: cv }]));
      localStorage.setItem('cv_builder_accent_theme', 'graphite');
      localStorage.setItem('cv_builder_linkedin_workspaces_v1', JSON.stringify([
        validWorkspace,
        { version: 2, id: 'empty-corrupt', label: 'Vacío corrupto', current: {}, draft: {} },
      ]));
    }, { cv: cvFixture.data, validWorkspace: workspaceFixture });
    const recoveryPage = await recoveryContext.newPage();
    const recoveryErrors = [];
    recoveryPage.on('pageerror', (error) => recoveryErrors.push(error.message));
    try {
      await recoveryPage.goto(`${origin}/?view=linkedin`, { waitUntil: 'domcontentloaded' });
      await recoveryPage.getByTestId('linkedin-recovery').waitFor();
      assert.equal(await recoveryPage.getByTestId('linkedin-workspace').count(), 1);
      assert.equal(await recoveryPage.getByTestId('linkedin-workspace-select').locator('option').count(), 2);
      await recoveryPage.getByRole('button', { name: 'Quitar datos corruptos', exact: true }).click();
      await assert.doesNotReject(() => recoveryPage.getByTestId('linkedin-recovery').waitFor({ state: 'hidden' }));
      await recoveryPage.getByTestId('show-cv').click();
      assert.equal(await recoveryPage.getByLabel('Nombre Completo').inputValue(), cvFixture.data.personalInfo.name);
      await recoveryPage.getByTestId('show-linkedin').click();
      await recoveryPage.getByTestId('linkedin-reset-assistant').click();
      const resetDialog = recoveryPage.getByRole('dialog', { name: 'Restablecer datos del Asistente LinkedIn' });
      await resetDialog.waitFor();
      assert.match(await resetDialog.innerText(), /cv_builder_current_cv.*no se modificarán|No se modificarán cv_builder_current_cv/iu);
      await recoveryPage.getByRole('button', { name: 'Restablecer Asistente LinkedIn', exact: true }).click();
      const preservedKeys = await recoveryPage.evaluate(() => ({
        currentCV: localStorage.getItem('cv_builder_current_cv'),
        presets: localStorage.getItem('cv_builder_local_presets'),
        theme: localStorage.getItem('cv_builder_accent_theme'),
        workspaces: localStorage.getItem('cv_builder_linkedin_workspaces_v1'),
        active: localStorage.getItem('cv_builder_active_linkedin_workspace_v1'),
        preferences: localStorage.getItem('cv_builder_linkedin_preferences_v1'),
      }));
      assert(preservedKeys.currentCV);
      assert(preservedKeys.presets);
      assert.equal(preservedKeys.theme, 'graphite');
      assert.equal(preservedKeys.workspaces, null);
      assert.equal(preservedKeys.active, null);
      assert.equal(preservedKeys.preferences, null);
      assert.deepEqual(recoveryErrors, []);
    } finally {
      await recoveryPage.close();
      await recoveryContext.close();
    }

    await page.addInitScript((data) => {
      localStorage.setItem('cv_builder_current_cv', JSON.stringify(data));
      if (!sessionStorage.getItem('linkedin_e2e_initialized')) {
        localStorage.removeItem('cv_builder_linkedin_workspaces_v1');
        localStorage.removeItem('cv_builder_active_linkedin_workspace_v1');
        sessionStorage.setItem('linkedin_e2e_initialized', 'true');
      }
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__linkedinCopiedText = text; } },
      });
      window.open = (...args) => {
        window.__linkedinOpened = args;
        return {};
      };
    }, cvFixture.data);
    await page.goto(`${origin}/?view=linkedin`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('linkedin-workspace').waitFor();
    await page.locator('#linkedin-new-label').fill('Perfil Backend - Prueba');
    await page.locator('#linkedin-new-target').fill('Backend Junior');
    await page.locator('#linkedin-new-url').fill('https://www.linkedin.com/in/example-e2e-profile-000000');
    await page.getByLabel('Estado inicial').selectOption('provisional');
    await page.getByTestId('linkedin-create-confirm').click();
    if (await page.getByRole('dialog').count() === 0) {
      const visibleAlerts = await page.getByRole('alert').allTextContents();
      assert.fail(`No se abrió la confirmación de creación. Alertas: ${visibleAlerts.join(' | ')}`);
    }
    await page.getByRole('button', { name: 'Crear workspace', exact: true }).click();
    await page.waitForTimeout(800);
    const provisionalWorkspace = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
    assert.equal(provisionalWorkspace.snapshotVerification.headline, 'provisional');
    assert.equal(provisionalWorkspace.current.headline.text, provisionalWorkspace.draft.headline.text);
    assert(provisionalWorkspace.steps.every((step) => step.status !== 'applied'));
    await page.locator('#linkedin-headline').fill('Backend Junior | C# | SQL Server | API REST');
    await page.getByTestId('linkedin-edit-current').click();
    await assert.doesNotReject(() => page.getByText('Estado: Base provisional').waitFor());
    await page.locator('#linkedin-headline').fill('Titular actual declarado');
    await page.getByRole('button', { name: 'Marcar sección como verificada' }).click();
    await assert.doesNotReject(() => page.getByText('Estado: Verificado manualmente').waitFor());
    await page.getByRole('button', { name: 'Borrador objetivo', exact: true }).click();
    await page.evaluate(() => {
      window.__originalStorageSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function blockedLinkedInStorage(key, value) {
        if (key === 'cv_builder_linkedin_workspaces_v1') throw new DOMException('full', 'QuotaExceededError');
        return window.__originalStorageSetItem.call(this, key, value);
      };
    });
    await page.locator('#linkedin-headline').fill('Backend Junior | C# | SQL Server | API REST | Cambio en memoria');
    await page.waitForTimeout(900);
    await assert.doesNotReject(() => page.getByRole('alert').filter({ hasText: /espacio suficiente|backup/u }).waitFor());
    assert.equal(await page.locator('#linkedin-headline').inputValue(), 'Backend Junior | C# | SQL Server | API REST | Cambio en memoria');
    await page.evaluate(() => { Storage.prototype.setItem = window.__originalStorageSetItem; });
    await page.getByRole('button', { name: 'Guardar progreso' }).click();
    await page.locator('#linkedin-headline').fill('Backend Junior | C# | SQL Server | API REST');
    await page.getByTestId('linkedin-view-diff').click();
    await assert.doesNotReject(() => page.getByText('Diferencias actual / borrador').waitFor());

    await page.getByTestId('linkedin-view-wizard').click();
    await page.getByRole('button', { name: 'Modo compacto' }).click();
    assert.equal(await page.getByTestId('linkedin-view-diff').count(), 0);
    await assert.doesNotReject(() => page.getByText(/Progreso \d+\/\d+/u).waitFor());
    await page.getByRole('button', { name: 'Copiar', exact: true }).click();
    const afterCopy = await page.evaluate(() => {
      const workspaces = JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]');
      return { copiedText: window.__linkedinCopiedText, workspace: workspaces[0] };
    });
    assert.match(afterCopy.copiedText, /Backend Junior/u);
    await page.waitForTimeout(800);
    const copiedWorkspace = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
    const copiedHeadlineStep = copiedWorkspace.steps.find((step) => step.section === 'headline');
    assert.equal(copiedHeadlineStep.status, 'copied');
    assert.equal(copiedHeadlineStep.appliedAt, '');

    await page.getByRole('button', { name: 'Copiar y abrir', exact: true }).click();
    const opened = await page.evaluate(() => window.__linkedinOpened);
    assert.match(opened[0], /^https:\/\/www\.linkedin\.com\//u);
    assert.equal(opened[1], '_blank');
    assert.match(opened[2], /noopener/u);

    await page.evaluate(() => { window.open = () => null; });
    await page.getByRole('button', { name: 'Copiar y abrir', exact: true }).click();
    await page.waitForTimeout(800);
    await assert.doesNotReject(() => page.getByRole('alert').filter({ hasText: /bloqueó la pestaña/u }).waitFor());

    await page.getByRole('button', { name: 'Marcar aplicado y continuar', exact: true }).click();
    await page.waitForTimeout(800);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByTestId('linkedin-workspace').waitFor();
    if (await page.getByRole('button', { name: 'Modo normal' }).count() === 0) {
      const alerts = await page.getByRole('alert').allTextContents();
      const stored = await page.evaluate(() => localStorage.getItem('cv_builder_linkedin_workspaces_v1'));
      assert.fail(`El modo compacto o workspace no se restauró. Alertas: ${alerts.join(' | ')}. Storage: ${stored?.slice(0, 300)}`);
    }
    await page.getByRole('button', { name: 'Modo normal' }).click();
    await page.getByTestId('linkedin-view-wizard').click();
    await page.getByRole('button', { name: /Revisar titular/u }).click();
    await assert.doesNotReject(() => page.getByText('Backend Junior | C# | SQL Server | API REST', { exact: true }).waitFor());
    const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
    assert.equal(persisted.steps.find((step) => step.section === 'headline').status, 'applied');

    const snapshotBeforeCancelledSync = JSON.stringify(persisted.current);
    await page.getByRole('button', { name: 'Tomar aplicados como actuales', exact: true }).click();
    await assert.doesNotReject(() => page.getByRole('dialog', { name: 'Tomar el borrador aplicado como actual' }).waitFor());
    await assert.doesNotReject(() => page.getByText(/Se recomienda exportar un backup antes de continuar/u).waitFor());
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const snapshotAfterCancelledSync = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0].current));
    assert.equal(snapshotAfterCancelledSync, snapshotBeforeCancelledSync);

    const backupDownload = page.waitForEvent('download');
    await page.getByTestId('linkedin-backup-all').click();
    assert.equal((await backupDownload).suggestedFilename(), 'linkedin-workspaces-backup.json');
    await page.waitForTimeout(800);
    const backedUp = await page.evaluate(() => JSON.parse(localStorage.getItem('cv_builder_linkedin_workspaces_v1') ?? '[]')[0]);
    assert(backedUp.lastBackupAt);

    const jsonDownload = page.waitForEvent('download');
    await page.getByTestId('linkedin-export-json').click();
    assert.match((await jsonDownload).suggestedFilename(), /\.json$/u);
    const markdownDownload = page.waitForEvent('download');
    await page.getByTestId('linkedin-export-markdown').click();
    assert.match((await markdownDownload).suggestedFilename(), /\.md$/u);

    const beforeFailedBatch = await page.getByTestId('linkedin-workspace-select').locator('option').count();
    await page.getByTestId('linkedin-import-input').setInputFiles([
      { name: 'valid-workspace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(workspaceFixture)) },
      { name: 'corrupt-workspace.json', mimeType: 'application/json', buffer: Buffer.from('{invalid') },
    ]);
    await assert.doesNotReject(() => page.getByRole('alert').filter({ hasText: /No se importó ningún workspace/u }).waitFor());
    assert.equal(await page.getByTestId('linkedin-workspace-select').locator('option').count(), beforeFailedBatch);

    await page.getByTestId('linkedin-import-input').setInputFiles(workspaceFixturePath);
    await page.getByTestId('linkedin-import-input').setInputFiles(workspaceFixturePath);
    await assert.doesNotReject(() => page.getByRole('dialog', { name: 'Resolver conflictos de importación' }).waitFor());
    for (const label of ['Reemplazar existentes', 'Importar como copia', 'Omitir existentes', 'Cancelar']) {
      assert.equal(await page.getByRole('button', { name: label, exact: true }).count(), 1);
    }
    await page.getByRole('button', { name: 'Importar como copia', exact: true }).click();
    const importedOptions = await page.getByTestId('linkedin-workspace-select').locator('option').allTextContents();
    assert(importedOptions.some((label) => label.includes('copia importada')));
    await page.getByTestId('linkedin-workspace-select').selectOption(workspaceFixture.id);
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).last().click();
    await page.getByTestId('show-cv').click();
    await assert.doesNotReject(() => page.getByText('Datos personales y perfil').waitFor());

    const pdfResponse = await page.request.post(`${origin}/api/export-pdf`, {
      data: { data: cvFixture.data, theme: 'graphite' },
    });
    assert.equal(pdfResponse.status(), 200);
    assert.match(pdfResponse.headers()['content-type'] ?? '', /^application\/pdf\b/i);
    assert((await pdfResponse.body()).length > 10_000);
  } finally {
    await page?.close();
    await context?.close();
    await browser?.close();
    await server.close();
  }
});
