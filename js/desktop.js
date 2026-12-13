import {evidenceExtras, openMail, sendWarningReply, warningReplyText} from './evidence.js';
import {line} from './dialogue.js';
import {phone} from './scene.js';
import {btn, node, normalize, p, prettyTime, row} from './ui.js';

const glyphs = {
  folder: '<path fill="#d3a657" d="M2 5h8l2 3h10v12H2z"/><path fill="#f3c874" d="M2 10h20l-2 10H2z"/>',
  mail: '<rect x="2" y="5" width="20" height="14" rx="3" fill="#9ccde7"/><path d="m3 7 9 7 9-7" fill="none" stroke="#28546d" stroke-width="1.5"/>',
  web: '<circle cx="12" cy="12" r="10" fill="#8bd3bd"/><path fill="none" stroke="#24594f" stroke-width="1.25" d="M3 9h18M3 15h18M12 2c-5 5-5 15 0 20 5-5 5-15 0-20Z"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3" fill="#c6def2"/><path fill="#3c546e" d="M8 6h8v11H8z"/><path stroke="#3c546e" stroke-linecap="round" d="M11 19h2"/>',
  notes: '<rect x="4" y="2" width="16" height="20" rx="2" fill="#efe9d8"/><path stroke="#7d735f" stroke-linecap="round" d="M8 7h8M8 11h8M8 15h6"/>',
};

function icon(name) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + glyphs[name] + '</svg>';
  return node('img',{src:'data:image/svg+xml,' + encodeURIComponent(svg),alt:''});
}

const mailRoute = (folder = 'inbox') => ({app:'mail',folder});
const fileRoute = folder => ({app:'files',folder});

export function desktop(game, route) {
  const {state} = game;
  const shortcuts = [
    ['mail','Почта',() => game.go('desktop',mailRoute())],
    ['folder','Мои материалы',() => game.go('desktop',fileRoute('materials'))],
    ['folder','Внутренний архив',() => game.go('desktop',fileRoute('archive'))],
    ['web','Браузер',() => game.go('browser')],
    ['phone','RavenNet',() => game.go('social')],
    ['notes','Блокнот',() => game.go('journal','notes')]
  ];
  const windowView = route?.app === 'mail' ? mailbox(game,route) : route?.app === 'files' ? files(game,route.folder) : null;

  return node('section',{class:'workstation','aria-label':'Редакционный компьютер'},
    node('header',{class:'workstation-header'},node('h1',{tabindex:'-1'},'Рабочий стол'),p('Редакция «Пульса»')),
    node('div',{class:'workstation-surface' + (windowView ? ' has-window' : '')},
      windowView ?? node('nav',{class:'desktop-icons','aria-label':'Ярлыки рабочего стола'},
        shortcuts.filter(([, label]) => state.flags.warningRead || label === 'Почта')
          .map(([symbol,label,open]) => btn([icon(symbol),node('span',{},label)],open,{class:'desktop-icon'})))),
    node('footer',{class:'workstation-taskbar'},
      btn('Вернуться к рабочему месту',() => game.visit('L01')),
      state.flags.introRead && !state.flags.wardCalled && btn('Взять телефон',() => phone(game),{class:'primary'}),
      node('time',{datetime:state.storyTime},state.storyTime.slice(11,16))));
}

function appWindow(game, name, symbol, content) {
  return node('section',{class:'desktop-window','aria-label':name},
    node('header',{class:'desktop-window-bar'},
      icon(symbol),node('h2',{tabindex:'-1','data-view-focus':true},name),
      btn('×',() => game.go('desktop'),{class:'window-close','aria-label':'Закрыть окно ' + name})),
    content);
}

function files(game, folder) {
  const selected = {
    materials: ['Мои материалы',[['folder','Папка Tomorrow Media',() => game.go('desktop',fileRoute('tomorrow'))]]],
    tomorrow: ['Tomorrow Media',[['notes','Черновик интервью',() => game.openEvidence('U02')]]],
    archive: ['Внутренний архив',[['notes','Исправления и опровержения',() => game.openEvidence('U05')]]]
  }[folder];
  if (!selected) return null;
  const [name,entries] = selected;
  return appWindow(game,name,'folder',node('div',{class:'desktop-files'},
    folder === 'tomorrow' && btn('← Мои материалы',() => game.go('desktop',fileRoute('materials'))),
    node('ul',{},entries.map(([symbol,label,open]) => node('li',{},btn([icon(symbol),node('span',{},label)],open))))));
}

function mailbox(game, route) {
  const {state,content} = game;
  const docs = content.documents;
  const folder = route.folder === 'sent' ? 'sent' : 'inbox';
  const inbox = [
    state.flags.wardCalled && {id:'U06',title:docs.U06.title,date:docs.U06.date,sender:'Отправитель скрыт'},
    {id:'U01',title:docs.U01.letter.subject,date:docs.U01.letter.date,sender:'Отправитель скрыт'},
    state.flags.inviteDigital && {id:'U04',title:'Пересланное приглашение',date:docs.U04.date,sender:'Пресс-служба Tomorrow Media'},
    state.flags.warningRead && {id:'U03',title:docs.U03.messages[1].subject,date:docs.U03.messages[1].date,sender:'Редакционная служба Tomorrow Media'}
  ].filter(Boolean);
  const sent = state.flags.warningRead ? [
    state.flags.warningReplied && {id:'reply',title:'Re: Не игнорируй',sender:'Отправитель скрыт',
      date:state.dialogueHistory.find(entry => entry.id === 'anonymous-reply')?.time ?? docs.U06.date},
    {id:'U03',title:docs.U03.messages[0].subject,date:docs.U03.messages[0].date,sender:'Редакционная служба Tomorrow Media'}
  ].filter(Boolean) : [];
  const messages = folder === 'inbox' ? inbox : sent;
  const current = messages.find(item => item.id === route.id);
  const draft = folder === 'sent' && route.id === 'reply' && !state.flags.warningReplied && state.flags.warningRead;
  const list = node('ul',{class:'mail-list'});
  const search = node('input',{type:'search',placeholder:'Поиск писем',maxlength:'120','aria-label':'Поиск писем'});
  const filter = () => {
    const query = normalize(search.value);
    const matches = messages.filter(message => normalize(message.title + ' ' + message.sender).includes(query));
    list.replaceChildren(...matches.map(message => node('li',{},
      btn([node('span',{class:'mail-list-sender'},message.sender),
        node('strong',{},message.title),node('time',{datetime:message.date},prettyTime(message.date))],
        () => openMail(game,message.id,folder),
        {'aria-current':current?.id === message.id ? 'true' : null}))));
    if (!matches.length) list.append(node('li',{class:'mail-empty'},query ? 'Писем не найдено.' : 'В этой папке пока нет писем.'));
  };
  search.addEventListener('input',filter);
  filter();

  return appWindow(game,'Почта','mail',node('div',{class:'mail-client' + (current || draft ? ' has-message' : '')},
    node('nav',{class:'mail-folders','aria-label':'Папки почты'},
      btn('Входящие',() => game.go('desktop',mailRoute()),{'aria-current':folder === 'inbox' ? 'page' : null}),
      btn('Исходящие',() => game.go('desktop',mailRoute('sent')),{'aria-current':folder === 'sent' ? 'page' : null})),
    node('section',{class:'mail-index','aria-label':folder === 'inbox' ? 'Список входящих писем' : 'Список исходящих писем'},
      search,list),
    node('section',{class:'mail-reader','aria-label':'Содержание письма'},
      (current || draft) && btn('← К списку писем',() => game.go('desktop',mailRoute(folder)),{class:'mail-back'}),
      draft ? reply(game,false) : current ? messageView(game,current,route.firstRead) : p('Выбери письмо из списка.','mail-empty'))));
}

function messageHeader(subject, metadata, date) {
  return node('header',{class:'mail-message-header'},
    node('h3',{tabindex:'-1','data-message-heading':true},subject),p(metadata),date && node('time',{datetime:date},prettyTime(date)));
}

function messageView(game, message, firstRead) {
  const {id,title,sender,date} = message;
  const doc = game.content.documents[id];
  if (id === 'reply') return reply(game,true);

  if (id === 'U01') return [
    messageHeader(title,'Отправитель не указан',date),
    p(doc.letter.body),
    node('p',{},node('a',{class:'mail-link',href:'#preview-TM-1312',onclick:event => {
      event.preventDefault();
      game.openEvidence('U01','letter');
    }},doc.address)),
    node('div',{class:'mail-evidence-actions'},line('Алекс','Отложенная новость? Что они там приготовили?'))
  ];

  const contents = id === 'U03' ? doc.messages.map((item,index) => node('section',{class:'mail-thread'},
    messageHeader(item.subject,index === 0 ? 'Кому: ' + sender : 'От: ' + sender,item.date),
    item.body.map(text => p(text)),item.attachment && p('Вложение · ' + item.attachment,'mail-attachment')))
    : [messageHeader(title,'От: ' + sender,date),doc.body.map(text => p(text))];
  return [
    contents,
    node('div',{class:'mail-evidence-actions'},evidenceExtras(game,doc,firstRead,() => openMail(game,'reply','sent')))
  ];
}

function reply(game, sent) {
  const title = sent ? 'Re: Не игнорируй' : 'Черновик ответа';
  return [
    messageHeader(title,'Кому: отправитель скрыт'),
    p(warningReplyText),
    sent ? p('Ответ пока не получен.','mail-empty')
      : row(btn('Отправить внутри игры',() => {
        sendWarningReply(game);
        openMail(game,'reply','sent');
      },{class:'primary'}))
  ];
}
