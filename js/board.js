import {add, categories, fragmentCatalog, refreshFindings, requiredFindings, validateFinding} from './state.js';
import {box, btn, dialog, node, p, row, section, select, title} from './ui.js';
import {hint, line, record} from './dialogue.js';
import {documentView} from './evidence.js';

export function board(game, view = 'overview') {
  const {state,content} = game;
  const tabs = row(btn('Карточки',() => game.go('board','overview')),
    btn('Сопоставить документы',() => game.go('board','compare')),
    btn('Следующий шаг',() => game.go('decision')));
  return [title('Доска расследования'),tabs,
    row(Object.entries(content.tasks).map(([id,task]) => btn(task.title + (state.findings.includes(id) ? ' ✓' : ''),
      () => game.go('board',id),{'aria-current':view === id ? 'page' : null}))),
    view === 'overview' ? overview(game) : view === 'compare' ? comparison(game) : taskView(game,view)];
}

function overview(game) {
  const {state,content} = game;
  const cards = [
    ...state.collectedEvidence.map(id => [id,content.documents[id].title,'Документ',() => game.openEvidence(id)]),
    ...state.observations.map(id => [id,content.observations[id],'Наблюдение']),
    ...state.pageSnapshots.map(page => [page.id,page.title,'Снимок страницы']),
    ...state.socialSnapshots.map(post => [post.id,'@' + post.authorId,'Публичное сообщение',() => game.go('social',{snapshot:post.versionId})]),
    ...state.findings.map(id => [id,content.tasks[id].title,'Обоснованный вывод',() => game.go('board',id)])
  ];
  const zones = [['inbox','Собранное'],['working','В работе'],['review','К проверке']];
  return [node('div',{class:'board-grid'},zones.map(([zone,label]) => node('section',{class:'board-lane'},
    node('h2',{},label),
    cards.filter(([id]) => (state.boardOrder[id] ?? 'inbox') === zone).map(([id,text,type,open]) =>
      box(p(type,'eyebrow'),open ? btn(text,open) : p(text),
        select('Разместить карточку',zones,zone,value => {
          state.boardOrder[id] = value;game.refresh();
        })))))),
    section('Рабочие гипотезы',state.hypotheses.map((text,i) => box(p(text),btn('Удалить гипотезу',() => {
      state.hypotheses.splice(i,1);game.refresh();
    }))), noteForm('Записать гипотезу',text => {
      if (state.hypotheses.length < 100) add(state.hypotheses,text);
      game.refresh();
    }))];
}

export function noteForm(label,save) {
  const field = node('textarea',{maxlength:'2400',rows:'3',required:true});
  return node('form',{onsubmit:event => {
    event.preventDefault();
    const text = field.value.trim();
    if (text) save(text);
  }},node('label',{class:'field'},label,field),node('button',{type:'submit'},'Сохранить'));
}

function comparison(game) {
  const {state,content} = game;
  const options = [['','Выбери собранный документ'],...state.collectedEvidence.map(id => [id,content.documents[id].title])];
  const match = ['U01','U02'].every(id => state.compared.includes(id));
  return [match && line('Алекс','Это моя формулировка. Слово в слово.'), node('div',{class:'compare-grid'},[0,1].map(index => {
    const current = state.compared[index];
    return node('section',{},select(index ? 'Правый документ' : 'Левый документ',options,current,value => {
      const pair = [state.compared[0] ?? '',state.compared[1] ?? ''];
      pair[index] = value;
      state.compared = pair;
      game.refresh();
    }),current && documentView(content.documents[current]));
  }))];
}

function taskView(game,id) {
  const {state,content} = game;
  const task = content.tasks[id];
  if (!task) return p('Выбери вывод для проверки.');
  const locked = state.flags.chapter1Complete && !state.chapter1Result?.legacy;
  const response = state.responses[id] ?? {};
  const validate = () => {
    const error = validateFinding(state,id,content);
    if (error) {
      dialog('Обоснование пока неполное',p(error),btn('Подсказка',() => hint(game,id)));
      return;
    }
    add(state.findings,id);
    record(state,'solved-' + id,'Обоснован вывод «' + task.title + '».');
    game.refresh();
    dialog('Вывод обоснован',task.reaction ? line('Нора',task.reaction) : p('Материалы подтверждают выбранную формулировку.'));
  };
  return box(node('h2',{},task.title),
    p(requiredFindings.includes(id) ? 'Основной вывод' : 'Дополнительная проверка','eyebrow'),
    p(task.prompt),state.findings.includes(id) && p('Обосновано','success'),
    node('fieldset',{disabled:locked},
      task.options && choices(game,id,task.options,response),
      task.classify && task.classify.map((text,index) =>
        select(text,[['','Выбрать категорию'],...categories],response.classifications?.[index],value => {
          const values = [...(state.responses[id]?.classifications ?? ['','',''])];
          values[index] = value;
          update(game,id,{classifications:values});
        })),
      id === 'F05' ? socialLinks(game) : task.groups?.map(([label],index) => attachmentGroup(game,id,label,index)),
      !locked && row(btn('Проверить вывод',validate,{class:'primary'}),btn('Подсказка',() => hint(game,id)))),
    locked && p('Эта доска сохранена как итог главы.','muted'));
}

function choices(game,id,options,response) {
  return node('fieldset',{class:'choices'},node('legend',{},'Формулировка вывода'),options.map((option,index) =>
    node('label',{class:'choice'},node('input',{type:'radio',name:'conclusion',value:index,checked:response.option === index,
      onchange:() => update(game,id,{option:index})}),node('span',{},option))));
}

function attachmentGroup(game,id,label,group) {
  const {state,content} = game;
  const fragments = fragmentCatalog(state,content);
  const current = state.boardLinks.filter(link => link.finding === id && link.group === group);
  const labelFor = fragment => fragment.source.toUpperCase() + ' · ' + fragment.text;
  const available = fragments.filter(fragment => !current.some(link => link.fragment === fragment.id));
  let selection = '';
  const attach = btn('Прикрепить',() => {
    if (!selection || state.boardLinks.length >= 180) return;
    state.boardLinks.push({finding:id,group,fragment:selection});
    update(game);
  },{disabled:true,'aria-label':'Прикрепить: ' + label});
  return node('section',{class:'attachment-group'},node('h3',{},label),
    current.map(link => {
      const fragment = fragments.find(item => item.id === link.fragment);
      return row(p(fragment ? labelFor(fragment) : link.fragment),btn('Убрать',() => {
        state.boardLinks = state.boardLinks.filter(item => item !== link);
        update(game);
      },{'aria-label':'Убрать: ' + (fragment ? labelFor(fragment) : link.fragment)}));
    }),
    row(select('Фрагмент · ' + label,[['','Выбрать фрагмент'],...available.map(fragment => [fragment.id,labelFor(fragment)])],
      '',value => {selection = value;attach.disabled = !value;}),attach));
}

function socialLinks(game) {
  const {state} = game;
  const posts = state.socialSnapshots;
  const options = [['','Выбери публикацию'],...posts.map(post => [post.id,'@' + post.authorId + ' · ' + post.text.slice(0,55) + '…'])];
  const label = id => '@' + (posts.find(post => post.id === id)?.authorId ?? id);
  let from = '';
  let to = '';
  const attach = btn('Добавить связь происхождения',() => {
    if (from && to && from !== to) {
      state.socialLinks = state.socialLinks.filter(link => link.from !== from);
      state.socialLinks.push({from,to,relation:'derivedFrom'});
      update(game);
    }
  },{disabled:true});
  const enable = () => {attach.disabled = !from || !to || from === to;};
  return section('Происхождение публикаций',
    posts.length < 3 && p('Открой публикации о показе в RavenNet. Анонс и оба пересказа сохраняются при чтении.','muted'),
    state.socialLinks.map(link => row(p(label(link.from) + ' → ' + label(link.to)),
      btn('Убрать связь ' + label(link.from),() => {
        state.socialLinks = state.socialLinks.filter(item => item !== link);
        update(game);
      }))),
    row(select('Пересказ',options,'',value => {from = value;enable();}),
      select('Его источник',options,'',value => {to = value;enable();}),attach),
    btn('Открыть RavenNet',() => game.go('social')));
}

function update(game,id,response) {
  if (id) game.state.responses[id] = response;
  refreshFindings(game.state,game.content);
  game.refresh();
}
