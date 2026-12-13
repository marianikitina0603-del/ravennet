export const SAVE_KEY = 'urock.necrolog.save.v1';
export const SETTINGS_KEY = 'urock.necrolog.settings';
export const requiredEvidence = ['U01', 'U02', 'U03', 'U04', 'U05', 'U06'];
export const requiredFindings = ['F01', 'F02', 'F03', 'F05'];
export const requiredPosts = ['R01', 'R02', 'R03'];
export const times = ['2026-12-12T23:47:00', '2026-12-12T23:48:00', '2026-12-12T23:49:00',
  '2026-12-13T00:15:00', '2026-12-13T00:20:00'];
export const categories = [['fact','Наблюдаемый факт'], ['claim','Чужое заявление'], ['unproved','Не доказано']];

export function newState() {
  return {
    schemaVersion: 2, campaignId: 'necrolog', chapter: 1, scene: 'S01', location: 'L01', storyTime: times[0],
    collectedEvidence: [], evidenceSnapshots: [], observations: [], pageSnapshots: [], socialSnapshots: [],
    socialLinks: [], inventory: [], findings: [], hypotheses: [], boardLinks: [], dialogueHistory: [],
    notes: [], hintLevels: {}, responses: {}, boardOrder: {}, compared: [],
    flags: {
      introRead: false, wardCalled: false, warningRead: false, sawInviteEdge: false,
      catMoved: false, draftWarningSeen: false, venueDeferred: false, chapter1Complete: false,
      inviteDigital: false, invitePhysical: false, warningReplied: false
    },
    nextChapter: null, chapter1Result: null
  };
}

export const add = (list, value) => { if (!list.includes(value)) list.push(value); };
export const hasPost = (state, id) => state.socialSnapshots.some(post => post.id === id);
export const hasPage = (state, id) => state.pageSnapshots.some(page => page.id === id);
export const linkExists = (state, from, to) => state.socialLinks.some(link =>
  link.from === from && link.to === to && link.relation === 'derivedFrom');

export function fragmentCatalog(state, content) {
  const fragments = state.collectedEvidence.flatMap(id =>
    (content.documents[id]?.fragments ?? []).map(fragment => ({...fragment, source: id})));
  if (hasPost(state, 'R05')) fragments.push(
    {id: 'r05_photo', source: 'R05', text: 'Заявленная дата съёмки: 18.09.2026'},
    {id: 'r05_published', source: 'R05', text: 'Дата публикации: 12.12.2026'});
  if (hasPost(state, 'R06')) fragments.push(
    {id: 'r06_clarification', source: 'R06', text: 'Уточнение Лины: «Фото сентябрьское»'});
  return fragments;
}

export function validateFinding(state, id, content) {
  const task = content.tasks[id];
  const response = state.responses[id] ?? {};
  if (id === 'F03') {
    if (!['fact', 'claim', 'unproved'].every((value, i) => response.classifications?.[i] === value)) {
      return 'Раздели собственное наблюдение, заявление отправителя и предположение о намерении.';
    }
  } else if (response.option !== 0) {
    return task.feedback?.[response.option] || 'Перечитай материалы и проверь, насколько далеко они позволяют зайти в выводе.';
  }

  if (id === 'F05') {
    if (!requiredPosts.every(post => hasPost(state, post))) return 'Открой и сохрани анонс и оба пересказа.';
    if (!linkExists(state, 'R03', 'R02') || !linkExists(state, 'R02', 'R01')) {
      return 'Проверь происхождение каждого из пересказов и укажи обе связи.';
    }
    return '';
  }

  const available = new Set(fragmentCatalog(state, content).map(fragment => fragment.id));
  const links = state.boardLinks.filter(link => link.finding === id && available.has(link.fragment));
  const missing = (task.groups ?? []).findIndex(([, fragments], group) =>
    !fragments.every(fragment => links.some(link => link.group === group && link.fragment === fragment)));
  return missing === -1 ? '' : 'Обоснование пока неполное. Проверь раздел «' + task.groups[missing][0] + '».';
}

export function refreshFindings(state, content) {
  state.findings = state.findings.filter(id => !validateFinding(state, id, content));
}

export function missingSteps(state, content) {
  const missing = requiredEvidence.filter(id => !state.collectedEvidence.includes(id))
    .map(id => 'Материал: ' + content.documents[id].title);
  for (const id of requiredFindings) {
    if (!state.findings.includes(id) || validateFinding(state, id, content)) {
      missing.push('Установить: ' + content.tasks[id].title);
    }
  }
  if (!hasPage(state, 'A01')) missing.push('Открыть публичный анонс Tomorrow Media после приглашения.');
  if (!state.observations.includes('O03')) missing.push('Найти карточку «Возвращение экспедиции» в медиаархиве.');
  return missing;
}

export function advanceTime(state, step, scene) {
  if (times[step] >= state.storyTime) {
    state.storyTime = times[step];
    state.scene = scene;
  }
}

export function livePosts(posts, state) {
  const latestVersions = posts.filter(post => post.visibility === 'public' && post.chapter <= state.chapter
    && (!post.availableAfter || state.flags[post.availableAfter])
    && post.publishedAt <= state.storyTime && (!post.editedAt || post.editedAt <= state.storyTime))
    .reduce((latest, post) => {
      const previous = latest.get(post.id);
      if (!previous || (post.editedAt ?? post.publishedAt) >= (previous.editedAt ?? previous.publishedAt)) latest.set(post.id, post);
      return latest;
    }, new Map());
  return [...latestVersions.values()].filter(post => !post.deleted).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function savePost(state, post, profiles) {
  if (!state.socialSnapshots.some(snapshot => snapshot.versionId === post.versionId)) {
    state.socialSnapshots.push({...structuredClone(post), author: structuredClone(profiles[post.authorId])});
  }
}

export async function publishedChapter(manifest, number, read) {
  const entry = manifest.chapters.find(chapter => chapter.id === number);
  if (!entry || !entry.module) return null;
  return read(entry);
}
