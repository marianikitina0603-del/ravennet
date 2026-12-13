import {add, advanceTime, hasPage, savePost} from './state.js';
import {btn, closeDialog, dialog, image, node, p, prettyTime, row, section, select, title, box, normalize} from './ui.js';
import {line, record} from './dialogue.js';

const reactions = {
  U01: 'Нет. Это уже не забавно.',
  U03: 'Я сам отправил этот абзац. Одиннадцатого декабря.',
  U04: 'А вот и приглашение, на которое я не собирался отвечать.',
  U05: 'Надеялся больше никогда не перечитывать это.',
  U06: 'Они? Кто — они?'
};

export function openMail(game, id = 'U01', folder = 'inbox') {
  const source = id === 'U04' ? 'digital' : '';
  const opened = id === 'U01' || id === 'reply' ? null : collectEvidence(game,id,source);
  if (!opened && id !== 'U01' && id !== 'reply') return;
  game.save();
  closeDialog();
  game.go('desktop',{app:'mail',folder,id,firstRead:opened ? !opened.known : false});
}

function collectEvidence(game, id, source = '') {
  const {state,content} = game;
  const known = state.collectedEvidence.includes(id);
  const permitted = {
    U01: source === 'letter', U06: state.flags.wardCalled,
    U02: state.flags.warningRead, U03: state.flags.warningRead, U05: state.flags.warningRead,
    U04: state.flags.warningRead && ((source === 'digital' && state.flags.sawInviteEdge)
      || (source === 'physical' && state.flags.catMoved))
  };
  if (!known && !permitted[id]) return;
  if (id === 'U04') {
    if (source === 'digital') state.flags.inviteDigital = true;
    if (source === 'physical') state.flags.invitePhysical = true;
  }
  if (!known) {
    add(state.collectedEvidence,id);
    if (id === 'U01') {
      state.flags.introRead = true;
      state.evidenceSnapshots.push(structuredClone(content.documents.U01));
    }
    if (id === 'U06') {
      state.flags.warningRead = true;
      advanceTime(state,2,'S03');
    }
    record(state,'collect-' + id,'В архив добавлен материал «' + content.documents[id].title + '».');
  }
  return {known,doc:content.documents[id]};
}

export function openEvidence(game, id, source = '') {
  if (id === 'U04' && source === 'digital') return openMail(game,'U04');
  const opened = collectEvidence(game,id,source);
  if (!opened) return;
  const {known,doc} = opened;
  const {state} = game;
  if (id === 'U01') {
    game.save();
    if (game.view !== 'browser' || game.route !== 'U01') {
      game.previewOrigin = {view:game.view,route:game.route,letter:source === 'letter',firstRead:!known};
    }
    goBrowser(game,'U01');
    window.scrollTo(0,0);
    return;
  }
  if (known) game.save();
  else game.refresh();
  dialog(doc.title, documentView(doc),
    id === 'U04' && (source === 'physical' || (!source && state.flags.invitePhysical)) && p('На распечатке, рукой Алекса: «Не иду. Сначала проверить источники».','paper-note'),
    evidenceExtras(game,doc,!known));
}

export function evidenceExtras(game, doc, firstRead, reply = () => replyWarning(game)) {
  const {id} = doc;
  const {state} = game;
  return [
    id === 'U04' && row(
      btn('Страница презентации', () => goBrowser(game,'A01')),
      btn('Публичный каталог', () => goBrowser(game,'O03'))
    ),
    firstRead && reactions[id] && line('Алекс',reactions[id]),
    id === 'U06' && firstRead && [
      line('Нора','Алекс? Ты там не разговариваешь с монитором опять?'),
      line('Алекс','В этот раз монитор знает обо мне больше, чем я сам.')
    ],
    row(
      id === 'U06' && btn('Ответить',reply),
      state.flags.warningRead && btn('Сопоставить на доске', () => {
        if (!state.compared.includes(id)) state.compared = [...state.compared.slice(-1),id];
        closeDialog(); game.go('board','compare');
      })
    ),
    fragments(game,doc)
  ];
}

export const warningReplyText = 'Кто вы? Что вы знаете?';

export function sendWarningReply(game) {
  game.state.flags.warningReplied = true;
  record(game.state,'anonymous-reply','Отправлен ответ на предупреждение. Ответ пока не получен.');
  game.save();
}

function replyWarning(game) {
  if (game.state.flags.warningReplied) {
    dialog('Исходящее сообщение', p(warningReplyText), p('Ответ пока не получен.','muted'));
    return;
  }
  dialog('Черновик ответа',p(warningReplyText),
    btn('Отправить внутри игры', () => {
      sendWarningReply(game);
      replyWarning(game);
    }));
}

export function documentView(doc) {
  if (doc.id === 'U01') return node('div',{class:'news-copy'},p(doc.address,'address'),newsArticle(doc,'h3'));
  return node('article',{class:'paper'},
    p(prettyTime(doc.date) + ' · ' + doc.provenance,'metadata'),
    doc.id === 'U02' && p('Не опубликовано','address'),
    doc.messages?.map(message => node('section',{class:'mail-message'},
      node('h3',{},message.subject),p(prettyTime(message.date),'metadata'),
      message.body.map(text => p(text)),message.attachment && p('Вложение · ' + message.attachment,'address')))
      ?? doc.body.map((text,i) => i === 0 && doc.id === 'U04' ? node('h3',{},text) : p(text)));
}

function browserWindow({tabs,address,back,backLabel = 'Назад',forward,home,close},body) {
  const control = (symbol,label,action) => btn(symbol,action,{
    'aria-label':label,title:label,class:'browser-control',disabled:!action
  });
  return node('section',{class:'browser-window','aria-label':'Внутриигровой браузер',onkeydown:event => {
    if (event.key === 'Escape' && !document.getElementById('dialog').open) close();
  }},
    node('div',{class:'browser-tabs'},tabs,control('×','Закрыть браузер',close)),
    node('div',{class:'browser-toolbar'},
      control('←',backLabel,back),
      forward !== undefined && control('→','Вперёд',forward),
      home && control('⌂','Новая вкладка',home),
      node('input',{class:'browser-address',type:'text',value:address,readonly:true,'aria-label':'Адрес страницы'})),
    body);
}

function siteMasthead(site,sectionName) {
  return node('header',{class:'news-masthead'},node('strong',{},site),sectionName && p(sectionName));
}

function newsArticle(doc,heading = 'h1') {
  const [publication,sectionName] = doc.body[0].split(' · ');
  return node('article',{class:'news-article'},
    siteMasthead(publication,sectionName),
    node('div',{class:'news-content'},
      p(doc.body[1],'news-status'),
      p(doc.body[2],'news-meta'),
      node(heading,{tabindex:heading === 'h1' ? '-1' : null,id:heading === 'h1' ? 'preview-TM-1312' : null},doc.body[3]),
      image('characters/alex','Алекс Рейн',{class:'preview-portrait'}),
      doc.body.slice(4).map(text => p(text))));
}

function previewPage(game) {
  const {state,content} = game;
  const origin = game.previewOrigin ?? {view:'scene',route:null};
  const doc = state.evidenceSnapshots.find(entry => entry.versionId === 'U01-v2') ?? content.documents.U01;
  const historical = state.evidenceSnapshots.find(entry => entry.versionId === 'U01-v1' && entry.body.length);
  const leave = (showLetter = false) => {
    game.go(origin.view,origin.route);
    if (showLetter && origin.route?.id !== 'U01') openMail(game);
  };
  return [
    browserWindow({
      tabs:node('span',{class:'browser-tab current'},'Tomorrow Media'),
      address:doc.address,
      back:() => leave(origin.letter),
      backLabel:origin.letter ? 'К письму' : 'Назад',
      close:() => leave()
    },newsArticle(doc)),
    node('section',{class:'preview-notes','aria-label':'Работа с уликой'},
      origin.firstRead && line('Алекс',reactions.U01),
      p(prettyTime(doc.date) + ' · ' + doc.provenance,'metadata'),
      row(btn('Исходное письмо',() => openMail(game)),
        historical && btn('Историческая копия',() => dialog('Прежняя версия превью',historical.body.map(text => p(text)))),
        state.flags.warningRead && btn('Сопоставить на доске',() => {
          if (!state.compared.includes('U01')) state.compared = [...state.compared.slice(-1),'U01'];
          game.save();
          game.go('board','compare');
        })),
      fragments(game,doc))
  ];
}

function fragments(game,doc) {
  return node('details',{},node('summary',{},'Фрагменты и заметки'),
    doc.fragments.map(fragment => box(p(fragment.text), btn('Цитировать в блокнот', () => {
      if (game.state.notes.length >= 100) return;
      add(game.state.notes,doc.title + ' · «' + fragment.text + '»');
      game.save();
      const status = document.getElementById('quote-status');
      status.textContent = 'Цитата в блокноте.';
    },{'aria-label':'Цитировать: ' + fragment.text}))),node('p',{id:'quote-status',role:'status'}));
}

export function goBrowser(game, route) {
  closeDialog();
  game.go('browser',route);
}

const browserSites = [
  ['A01','Презентация','Tomorrow Media','Пресс-центр'],
  ['O02','Горизонт','Выставочный комплекс «Горизонт»','Посетителям'],
  ['O03','Медиаархив','Городской медиаархив Рейвенпорта']
];

function localLink(label,fragment,open) {
  return node('a',{href:'#' + fragment,class:'site-link',onclick:event => {
    event.preventDefault();
    open();
  }},label);
}

export function browse(game, route) {
  const {state,pages,content,browserTrail} = game;
  if (route === 'U01' && state.collectedEvidence.includes('U01')) return previewPage(game);
  const current = browserSites.find(([id]) => id === route);
  const page = current && pages[route];
  const jump = delta => {
    browserTrail.index += delta;
    game.go('browser',browserTrail.pages[browserTrail.index]);
  };
  const tabs = node('nav',{class:'browser-tab-list','aria-label':'Вкладки браузера'},
    !page && node('span',{class:'browser-tab current','aria-current':'page'},'Новая вкладка'),
    browserSites.map(([id,label]) => btn(label,() => game.go('browser',id),{
      class:'browser-tab',
      'aria-current':route === id ? 'page' : null
    })));
  const chrome = {
    tabs,address:page?.address ?? 'about:blank',
    back:browserTrail.index > 0 ? () => jump(-1) : null,
    forward:browserTrail.index < browserTrail.pages.length - 1 ? () => jump(1) : null,
    home:() => game.go('browser'),
    close:() => game.go('desktop')
  };
  if (!page) return browserWindow(chrome,node('section',{class:'browser-start'},
    node('h1',{tabindex:'-1'},'Новая вкладка'),
    node('nav',{'aria-label':'Сайты'},browserSites.map(([id,,site]) =>
      localLink(site,id,() => game.go('browser',id))))));

  let body;
  if (route === 'A01') {
    if (!state.collectedEvidence.includes('U04')) body = p('Анонс готовится.');
    else {
      if (!hasPage(state,'A01')) {
        state.pageSnapshots.push(structuredClone(page));
        advanceTime(state,3,'S08');
        record(state,'see-a01','Сохранена первоначальная версия публичного анонса Tomorrow Media.');
        game.save();
      }
      body = [
        p(prettyTime(page.date) + ' · Снимок сохранён','news-meta'),
        page.body.map(text => p(text)),
        row(localLink('Каталог медиаархива','O03',() => game.go('browser','O03')),
          localLink('Обсуждения в RavenNet','ravennet',() => game.go('social')))
      ];
    }
  } else if (route === 'O02') {
    add(state.observations,'O02');
    record(state,'see-o02','Прочитано объявление о режиме доступа в «Горизонт».');
    game.save();
    body = p(content.observations.O02);
  } else {
    body = catalogView(game);
  }
  const heading = route === 'O03' ? 'Каталог коллекций' : page.title;
  return browserWindow(chrome,node('article',{class:'news-article browser-site browser-site-' + route.toLowerCase()},
    siteMasthead(current[2],current[3]),
    node('div',{class:'news-content'},node('h1',{tabindex:'-1'},heading),body)));
}

function catalogView(game) {
  const {state,content} = game;
  const catalog = game.catalogState ??= {query:'',searched:false,open:false};
  const ready = state.collectedEvidence.includes('U04');
  const field = node('input',{type:'search',placeholder:'Название проекта',maxlength:'120',value:catalog.query});
  const result = node('div',{class:'catalog-result','aria-live':'polite'});
  const renderResult = () => {
    const term = normalize(catalog.query).replace(/[«»"]/g,'');
    if (catalog.open && ready && state.observations.includes('O03')) {
      const heading = node('h2',{tabindex:'-1'},'Возвращение экспедиции');
      result.replaceChildren(heading,p(content.observations.O03),
        btn('Выбрать следующий шаг',() => game.go('decision'),{class:'primary'}));
      return heading;
    }
    if (!catalog.searched) return;
    if (term.length > 2 && normalize('Возвращение экспедиции').includes(term)) {
      result.replaceChildren(node('h2',{},'Возвращение экспедиции'),p('Август 2026','news-meta'),
        ready ? btn('Открыть карточку коллекции',open) : p('Уточни, какой проект связан с делом, по материалам редакции.','news-meta'));
    } else result.replaceChildren(p('По этому запросу коллекций не найдено.','news-meta'));
  };
  const open = () => {
    add(state.observations,'O03');
    record(state,'see-o03','Найдена карточка «Возвращение экспедиции».');
    game.save();
    catalog.open = true;
    renderResult().focus();
  };
  const search = () => {
    Object.assign(catalog,{query:field.value,searched:true,open:false});
    renderResult();
  };
  renderResult();
  return [
    node('form',{class:'catalog-search',onsubmit:event => {event.preventDefault();search();}},
      node('label',{class:'field'},'Поиск по каталогу',field),node('button',{type:'submit'},'Найти')),
    row(ready && localLink('Искать «Возвращение экспедиции»','catalog-search',() => {
      field.value = 'Возвращение экспедиции';
      search();
    }),
    !catalog.open && state.observations.includes('O03') && localLink('Карточка из материалов расследования','catalog-record',open)),
    result
  ];
}

export function evidenceList(game, filter = 'all') {
  const {state,content} = game;
  const entries = [
    ...state.collectedEvidence.map(id => {
      const doc = content.documents[id];
      return {id,label:doc.title,meta:prettyTime(doc.date) + ' · ' + doc.provenance,
        kind:doc.kind === 'correspondence' ? 'mail' : 'docs',open:() => game.openEvidence(id)};
    }),
    ...state.observations.map(id => ({id,label:content.observations[id].split(' · ')[0],kind:'observations',open:() => dialog('Наблюдение',p(content.observations[id]))})),
    ...state.pageSnapshots.map(page => ({id:page.id,label:page.title,meta:prettyTime(page.date),kind:'docs',
      open:() => dialog('Снимок страницы',node('article',{class:'paper'},p(page.address,'address'),page.body.map(text => p(text))))})),
    ...state.socialSnapshots.map(post => ({id:post.versionId,label:post.author.name.split(' · ')[0],meta:prettyTime(post.publishedAt),
      kind:'social',open:() => game.go('social',{snapshot:post.versionId})}))
  ];
  const shown = entries.filter(entry => filter === 'all' || filter === entry.kind);
  return [title('Архив улик','Глава I'),select('Тип материала',[
    ['all','Все'],['docs','Документы и страницы'],['mail','Переписка'],['observations','Наблюдения'],['social','RavenNet']
  ],filter,value => game.go('evidence',value,false)),
  section('Материалы дела', shown.length ? shown.map(entry => box(btn(entry.label,entry.open),entry.meta && p(entry.meta,'muted')))
    : p('В этом разделе пока пусто.','muted'))];
}

export function collectPost(game, post) {
  const size = game.state.socialSnapshots.length;
  savePost(game.state,post,game.social.profiles);
  if (size === game.state.socialSnapshots.length) return;
  record(game.state,'post-' + post.versionId,'Сохранена публикация @' + post.authorId + ' · ' + prettyTime(post.publishedAt) + '.');
  game.save();
}
