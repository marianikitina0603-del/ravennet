import {SAVE_KEY, SETTINGS_KEY, newState, times, requiredEvidence, fragmentCatalog, refreshFindings,
  missingSteps, savePost} from './state.js';

const schemaError = 'Сохранение имеет неверную структуру или содержит недоступные материалы.';
export const maxSaveSize = 2 * 1024 * 1024;
const plain = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const string = (value, limit = 2400) => typeof value === 'string' && value.length <= limit;
const allowed = (list, values) => list.every(value => values.includes(value));
const distinct = list => [...new Set(list)];

function check(condition, message = schemaError) {
  if (!condition) throw new Error(message);
}

export function defaultSettings() {
  return {sound: false, volume: 35, motion: true, fontSize: 16, hotspots: true};
}

export function readSettings() {
  const settings = defaultSettings();
  try {
    const data = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    for (const key of ['sound', 'motion', 'hotspots']) {
      if (typeof data?.[key] === 'boolean') settings[key] = data[key];
    }
    if (Number.isInteger(data?.volume) && data.volume >= 0 && data.volume <= 100) settings.volume = data.volume;
    if ([16,18,20].includes(data?.fontSize)) settings.fontSize = data.fontSize;
  } catch {
    // The narrative can be played even when browser storage is disabled.
  }
  return settings;
}

export function writeSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch { /* Settings still apply in this tab. */ }
}

export function restore(raw, content, social, pages, manifest) {
  check(string(raw, maxSaveSize), 'Файл сохранения слишком большой.');
  const input = JSON.parse(raw);
  check(plain(input) && input.campaignId === 'necrolog' && [1,2].includes(input.schemaVersion),
    'Эта версия сохранения не поддерживается.');
  const legacy = input.schemaVersion === 1;
  check(Number.isInteger(input.chapter) && input.chapter >= 1
    && (input.chapter === 1 || manifest.chapters.some(entry => entry.id === input.chapter && entry.module)));
  const state = newState();
  const arrays = ['collectedEvidence','observations','pageSnapshots','socialSnapshots','socialLinks','inventory','findings',
    'hypotheses','boardLinks','dialogueHistory','notes','evidenceSnapshots','compared'];
  for (const key of arrays) {
    if (legacy && input[key] === undefined) continue;
    check(Array.isArray(input[key]) && input[key].length <= 180);
    state[key] = input[key];
  }
  for (const key of ['flags','hintLevels','responses','boardOrder']) {
    if (legacy && input[key] === undefined && key !== 'flags') continue;
    check(plain(input[key]));
  }
  for (const key of Object.keys(state.flags)) {
    if (!(key in input.flags)) continue;
    check(typeof input.flags[key] === 'boolean');
    state.flags[key] = input.flags[key];
  }
  for (const key of ['chapter','scene','location','storyTime','nextChapter']) state[key] = input[key];
  check(['L01','L02','L03','L04'].includes(state.location) && times.includes(state.storyTime)
    && ['S01','S02','S03','S08','S10'].includes(state.scene));
  const taskIds = Object.keys(content.tasks);
  check(allowed(state.collectedEvidence, Object.keys(content.documents)) && allowed(state.findings, taskIds)
    && allowed(state.observations, Object.keys(content.observations)) && allowed(state.inventory, ['catfood'])
    && allowed(state.compared, ['', ...Object.keys(content.documents)]) && state.compared.length <= 2);
  if (!state.flags.chapter1Complete) {
    const expectedStep = state.pageSnapshots.length ? 3 : state.flags.warningRead ? 2 : state.flags.wardCalled ? 1 : 0;
    check(state.storyTime === times[expectedStep] && state.scene === ['S01','S02','S03','S08'][expectedStep]
      && state.nextChapter === null);
    check(state.flags.introRead === state.collectedEvidence.includes('U01')
      && state.flags.warningRead === state.collectedEvidence.includes('U06')
      && state.flags.wardCalled === state.observations.includes('O01')
      && (!state.flags.wardCalled || state.flags.introRead) && (!state.flags.warningRead || state.flags.wardCalled)
      && (state.flags.warningRead || (state.collectedEvidence.every(id => id === 'U01')
        && state.observations.every(id => id === 'O01') && !state.socialSnapshots.length && state.location === 'L01'))
      && (!state.pageSnapshots.length || state.collectedEvidence.includes('U04'))
      && (!state.observations.includes('O03') || state.collectedEvidence.includes('U04')));
  } else {
    check(state.nextChapter === 2 && state.storyTime === times[4] && state.scene === 'S10'
      && requiredEvidence.every(id => state.collectedEvidence.includes(id)));
    if (legacy) Object.assign(state.flags, {introRead:true, wardCalled:true, warningRead:true});
  }
  for (const key of ['collectedEvidence','observations','findings','inventory']) state[key] = distinct(state[key]);
  check(state.notes.length <= 100 && state.hypotheses.length <= 100
    && [...state.notes, ...state.hypotheses].every(value => string(value)));
  check(state.dialogueHistory.every(value => plain(value) && string(value.id, 100) && string(value.text)
    && times.includes(value.time)));
  check(state.pageSnapshots.every(page => plain(page) && page.id === 'A01'
    && (legacy || page.versionId === pages.A01.versionId)));
  state.pageSnapshots = state.pageSnapshots.length ? [structuredClone(pages.A01)] : [];
  check(state.evidenceSnapshots.every(doc => plain(doc) && doc.id === 'U01' &&
    (doc.versionId === 'U01-v2' || doc.versionId === 'U01-v1') &&
    (!doc.body || Array.isArray(doc.body) && doc.body.length < 50 && doc.body.every(line => string(line)))));
  state.evidenceSnapshots = state.evidenceSnapshots.map(doc => doc.versionId === 'U01-v2'
    ? structuredClone(content.documents.U01)
    : {id: 'U01', versionId: 'U01-v1', body: doc.body ?? []});
  if (state.collectedEvidence.includes('U01') && !state.evidenceSnapshots.some(doc => doc.versionId === 'U01-v2')) {
    state.evidenceSnapshots.push(structuredClone(content.documents.U01));
  }
  const snapshots = state.socialSnapshots;
  state.socialSnapshots = [];
  for (const snap of snapshots) {
    check(plain(snap));
    const post = social.posts.find(post => post.id === snap.id && post.versionId === snap.versionId);
    check(post && post.chapter <= state.chapter && state.flags.warningRead
      && post.publishedAt <= state.storyTime && (!post.editedAt || post.editedAt <= state.storyTime));
    savePost(state, post, social.profiles);
  }
  const postIds = state.socialSnapshots.map(post => post.id);
  for (const link of state.socialLinks) {
    check(plain(link) && link.from !== link.to && allowed([link.from,link.to], postIds) && link.relation === 'derivedFrom');
  }
  state.socialLinks = [...new Map(state.socialLinks.map(link => [link.from, {
    from: link.from, to: link.to, relation: 'derivedFrom'
  }])).values()];
  const fragments = fragmentCatalog(state, content).map(fragment => fragment.id);
  state.boardLinks = state.boardLinks.map(link => {
    check(plain(link) && taskIds.includes(link.finding) && fragments.includes(link.fragment) &&
      Number.isInteger(link.group) && link.group >= 0 && link.group < (content.tasks[link.finding].groups?.length ?? 0));
    return {finding: link.finding, group: link.group, fragment: link.fragment};
  });
  for (const [id, response] of Object.entries(input.responses ?? {})) {
    check(taskIds.includes(id) && plain(response));
    if (id === 'F03') {
      check(Array.isArray(response.classifications) && response.classifications.length === 3 &&
        allowed(response.classifications, ['','fact','claim','unproved']));
      state.responses[id] = {classifications: response.classifications};
    } else {
      check(Number.isInteger(response.option) && response.option >= 0 && response.option < content.tasks[id].options.length);
      state.responses[id] = {option: response.option};
    }
  }
  for (const [key, level] of Object.entries(input.hintLevels ?? {})) {
    check(Object.hasOwn(content.hints,key) && Number.isInteger(level) && level >= 0 && level <= 3);
    state.hintLevels[key] = level;
  }
  for (const [key, position] of Object.entries(input.boardOrder ?? {})) {
    check(allowed([key], [...requiredEvidence, ...Object.keys(content.observations), ...postIds, ...taskIds, 'A01'])
      && allowed([position], ['inbox','working','review']));
    state.boardOrder[key] = position;
  }
  if (state.flags.chapter1Complete) {
    const result = input.chapter1Result;
    const migrated = legacy || result?.legacy === true;
    if (!migrated) {
      check(plain(result) && result.storyTime === times[4] && Array.isArray(result.findings)
        && allowed(result.findings, taskIds) && [...state.findings].every(id => result.findings.includes(id))
        && missingSteps(state,content).length === 0);
    }
    state.chapter1Result = {storyTime: times[4], findings: legacy ? [...state.findings] : result.findings, legacy: migrated};
    check(Array.isArray(state.chapter1Result.findings) && allowed(state.chapter1Result.findings, taskIds));
  } else {
    refreshFindings(state, content);
  }
  return state;
}
