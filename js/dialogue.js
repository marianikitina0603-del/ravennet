import {btn, dialog, image, node, p, row} from './ui.js';

export function record(state, id, text) {
  if (!state.dialogueHistory.some(item => item.id === id)) {
    if (state.dialogueHistory.length >= 180) state.dialogueHistory.shift();
    state.dialogueHistory.push({id, text, time: state.storyTime});
  }
}

export function line(person, text) {
  const avatar = person === 'Нора' ? 'nora' : person === 'Алекс' ? 'alex' : null;
  return node('div', {class:'dialogue-line'}, avatar && image('characters/' + avatar, ''),
    node('div', {}, person && node('strong', {}, person), p(text)));
}

export function hint(game, id) {
  const hints = game.content.hints[id];
  const level = Math.min(3, (game.state.hintLevels[id] ?? 0) + 1);
  game.state.hintLevels[id] = level;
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
  const first = !state.dialogueHistory.some(item => item.id === 'nora-first');
  record(state,'nora-first','Поговорили с Норой в редакции.');
  game.save();
  const reply = (id, text, answer) => {
    record(state,id,'Нора: ' + text);
    game.save();
    dialog('Разговор с Норой', line('Нора',text), answer && line('Алекс',answer),
      btn('Вернуться к разговору', () => nora(game)));
  };
  dialog('Нора Чен',
    first ? [
      line('Нора','Что случилось?'),
      line('Алекс','Мне прислали завтрашний выпуск Tomorrow Media. Судя по заголовку, утро у меня не задалось.'),
      line('Нора','Покажи оригинал. Не пересказывай.')
    ] : line('Нора','Что удалось найти?'),
    row(
      btn('Показать некролог', () => reply('nora-u01','Это превью, а не свидетельство о смерти. Пока мы знаем только, что такой текст существует. Вопрос — откуда он взялся.')),
      btn('Показать предупреждение', () => reply('nora-u06','Отправитель утверждает, что есть другие варианты. Не будем считать это установленным фактом, пока не найдём подтверждение.')),
      btn('Кто прислал письмо?', () => reply('nora-source','Я не могу подтвердить личность отправителя. Давай сначала проверим то, что можем проверить. Если удастся получить разрешение источника, я расскажу больше.')),
      btn('Марк не отвечает. Он с ними?', () => reply('nora-ward','Непринятый звонок ничего не говорит о его участии. Мы пока даже не знаем, настоящая ли это цитата.')),
      state.collectedEvidence.includes('U05') && btn('Показать опровержение', () =>
        reply('nora-u05','Ты тогда принял один черновик за окончательное решение. Исправление было правильным поступком. Теперь не повторяй ту же ошибку.','Поэтому на этот раз — сначала доказательства.')),
      state.flags.sawInviteEdge && btn('Есть копия приглашения?', () => game.openEvidence('U04','digital')),
      state.collectedEvidence.includes('U04') && !state.findings.includes('F05') && btn('Кто пишет о показе?', () =>
        reply('nora-social','Посмотри RavenNet. Об этом показе пишут разные сообщества. Только не принимай количество сообщений за количество свидетелей.')),
      btn('Что мне делать?', () => hint(game,nextHint(game)))
    ));
}
