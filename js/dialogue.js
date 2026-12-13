import {btn, dialog, image, node, p, row} from './ui.js';

const opening = [
  ['Нора','Что случилось?'],
  ['Алекс','Мне прислали завтрашний выпуск Tomorrow Media. Судя по заголовку, утро у меня не задалось.'],
  ['Нора','Покажи оригинал. Не пересказывай.']
];

const noraQuestions = [
  {id:'nora-u01',label:'Показать некролог',message:'Вот некролог.',
    reply:'Это превью, а не свидетельство о смерти. Пока мы знаем только, что такой текст существует. Вопрос — откуда он взялся.'},
  {id:'nora-u06',label:'Показать предупреждение',message:'Вот ещё одно письмо. Меня предупреждают.',
    reply:'Отправитель утверждает, что есть другие варианты. Не будем считать это установленным фактом, пока не найдём подтверждение.'},
  {id:'nora-source',label:'Кто прислал письмо?',
    reply:'Я не могу подтвердить личность отправителя. Давай сначала проверим то, что можем проверить. Если удастся получить разрешение источника, я расскажу больше.'},
  {id:'nora-ward',label:'Марк не отвечает. Он с ними?',
    reply:'Непринятый звонок ничего не говорит о его участии. Мы пока даже не знаем, настоящая ли это цитата.'},
  {id:'nora-u05',label:'Показать опровержение',message:'Посмотри это опровержение.',
    reply:'Ты тогда принял один черновик за окончательное решение. Исправление было правильным поступком. Теперь не повторяй ту же ошибку.',
    followUp:'Поэтому на этот раз — сначала доказательства.',
    available:state => state.collectedEvidence.includes('U05')},
  {id:'nora-invite',label:'Есть копия приглашения?',
    reply:'Да, переслала тебе копию. Посмотри письмо с приглашением.',
    available:state => state.flags.sawInviteEdge,
    action:game => {game.state.flags.inviteDigital = true;}},
  {id:'nora-social',label:'Кто пишет о показе?',
    reply:'Посмотри RavenNet. Об этом показе пишут разные сообщества. Только не принимай количество сообщений за количество свидетелей.',
    available:state => state.collectedEvidence.includes('U04') && !state.findings.includes('F05')},
  {id:'nora-hint',label:'Что мне делать?',
    reply:game => revealHint(game,nextHint(game)).text}
];

const topics = new Map(noraQuestions.map(topic => [topic.id,topic]));

export function record(state, id, text) {
  if (state.dialogueHistory.some(item => item.id === id)) return;
  if (state.dialogueHistory.length >= 180) {
    const oldestJournalEntry = state.dialogueHistory.findIndex(item => item.id !== 'nora-first' && !topics.has(item.id));
    state.dialogueHistory.splice(Math.max(0,oldestJournalEntry),1);
  }
  const entry = {id, text, time: state.storyTime};
  state.dialogueHistory.push(entry);
  return entry;
}

export function line(person, text) {
  const avatar = person === 'Нора' ? 'nora' : person === 'Алекс' ? 'alex' : null;
  return node('div', {class:'dialogue-line'}, avatar && image('characters/' + avatar, ''),
    node('div', {}, person && node('strong', {}, person), p(text)));
}

function revealHint(game, id) {
  const hints = game.content.hints[id];
  const level = Math.min(3, (game.state.hintLevels[id] ?? 0) + 1);
  game.state.hintLevels[id] = level;
  return {hints,level,text:hints[level - 1]};
}

export function hint(game, id) {
  const {hints,level} = revealHint(game,id);
  game.save();
  dialog('Подсказка ' + level + ' из 3', hints.slice(0,level).map(text => p(text)),
    level < 3 && row(btn('Следующая подсказка', () => hint(game,id))));
}

export function nextHint(game) {
  const state = game.state;
  if (!state.collectedEvidence.includes('U04')) return 'U04';
  if (!state.collectedEvidence.includes('U05')) return 'U05';
  return ['F01','F02','F03','F05'].find(id => !state.findings.includes(id)) ?? 'A01/O03';
}

export function nora(game) {
  const {state} = game;
  record(state,'nora-first','Поговорили с Норой в редакции.');
  // Earlier versions opened the forwarded letter without adding a chat turn.
  if (state.flags.inviteDigital) record(state,'nora-invite','Нора: ' + topics.get('nora-invite').reply);
  game.save();

  const history = state.dialogueHistory.filter(entry => topics.has(entry.id));
  const asked = new Set(history.map(entry => entry.id));
  const thread = node('div',{class:'chat-log',role:'log','aria-label':'Переписка с Норой','aria-live':'polite',tabindex:'0'},
    opening.map(([person,text]) => chatMessage(person,text)),
    history.map(entry => chatExchange(game,entry)));
  const choices = node('div',{class:'chat-choices'});

  function updateChoices() {
    const available = noraQuestions.filter(topic => !asked.has(topic.id) && (!topic.available || topic.available(state)));
    choices.replaceChildren(...(available.length ? available.map(topic => btn(topic.label,() => ask(topic)))
      : [p('Пока нет новых вопросов.','muted')]));
  }

  function ask(topic) {
    if (asked.has(topic.id)) return;
    const reply = typeof topic.reply === 'function' ? topic.reply(game) : topic.reply;
    const entry = record(state,topic.id,'Нора: ' + reply);
    if (!entry) return;
    topic.action?.(game);
    asked.add(topic.id);
    game.save();
    const messages = chatExchange(game,entry);
    thread.append(...messages);
    updateChoices();
    thread.scrollTop = thread.scrollHeight;
    messages.at(-1).focus({preventScroll:true});
  }

  updateChoices();
  dialog('Нора Чен',node('section',{class:'nora-chat'},thread,
    node('section',{class:'chat-replies','aria-label':'Вопросы Норе'},choices)));
  thread.scrollTop = thread.scrollHeight;
}

function chatExchange(game, entry) {
  const topic = topics.get(entry.id);
  const extra = topic.id === 'nora-invite' && btn('Открыть письмо с приглашением',() => game.openEvidence('U04','digital'));
  return [
    chatMessage('Алекс',topic.message ?? topic.label),
    chatMessage('Нора',entry.text.replace(/^Нора: /,''),extra),
    ...(topic.followUp ? [chatMessage('Алекс',topic.followUp)] : [])
  ];
}

function chatMessage(person,text,extra) {
  const outgoing = person === 'Алекс';
  return node('div',{class:'chat-message ' + (outgoing ? 'outgoing' : 'incoming'),tabindex:'-1'},
    image('characters/' + (outgoing ? 'alex' : 'nora'),''),
    node('div',{class:'chat-bubble'},node('strong',{},person),p(text),extra));
}
