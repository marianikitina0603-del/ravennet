import {add, advanceTime} from './state.js';
import {line, nora, record} from './dialogue.js';
import {box, btn, closeDialog, dialog, image, node, p, row, title} from './ui.js';
import {openMail} from './evidence.js';

export const locations = {L01:'Рабочее место',L02:'Редакция',L03:'Кухня'};
const art = {L01:'desk',L02:'common',L03:'kitchen'};

export function scene(game) {
  const {state} = game;
  const intro = !state.flags.warningRead;
  const location = intro ? 'L01' : state.location;
  const actions = sceneActions(game,location);
  const primary = !state.flags.introRead ? btn('Открыть новое письмо', () => openMail(game), {class:'primary'})
    : !state.flags.wardCalled ? btn('Взять телефон', () => phone(game), {class:'primary'})
    : btn('Прочитать предупреждение', () => game.openEvidence('U06'), {class:'primary'});
  const sky = node('div',{class:'scene-art'},
    image('locations/' + art[location], '', {loading:'eager',class:'scene-background'}),
    location === 'L02' && !state.flags.catMoved && image('props/sonya-printer','',{class:'sprite sonya-printer'}),
    location === 'L03' && state.flags.catMoved && image('props/sonya-bowl','',{class:'sprite sonya-bowl'}),
    game.settings.hotspots && actions.filter(action => action.area).map(({label, click, area}) => {
      const [x, y, width, height] = area;
      return btn('',click,{
        class:'hotspot',
        'aria-label':label,
        style:`--x:${x}%;--y:${y}%;--width:${width}%;--height:${height}%`
      });
    }));
  return [title(locations[location], 'Редакция «Пульса» · Рейвенпорт'),
    !intro && row(Object.entries(locations).map(([id,label]) => btn(label,() => game.visit(id),
      {'aria-current':id === location ? 'location' : null}))),
    node('div',{class:'scene-layout'},sky,
      node('aside',{class:'scene-actions'},
        intro && box(line('Алекс',!state.flags.introRead ?
          'Город давно уснул. Редакция — нет. Ещё один запрос без ответа. Ещё один материал, который кому-то очень не нравится.'
          : state.flags.wardCalled ? 'Ещё одно письмо. Снова без имени.' : 'Марк. Надо позвонить Марку.'),primary),
        node('h2',{},'Осмотреть'),
        node('div',{class:'object-list'},actions.map(action => btn(action.label,action.click,{class:'object-button'}))),
        !intro && p(location === 'L02' && !state.flags.catMoved ? 'Соня спит на принтере поверх бумаг.' :
          location === 'L03' && state.flags.catMoved ? 'Соня занята кормом у миски.' : '', 'muted')))];
}

function sceneActions(game,location) {
  const {state} = game;
  const action = (label,click,area) => ({label,click,area});
  const look = (label,text,area) => action(label,() => dialog(label,p(typeof text === 'function' ? text() : text)),area);
  if (location === 'L01') return [
    action('Компьютер',() => state.flags.warningRead ? game.go('desktop') :
      state.flags.wardCalled ? game.openEvidence('U06') : openMail(game),[51,42,29,21]),
    state.flags.introRead && action('Телефон',() => phone(game),[71,64,7,9]),
    look('Записная книжка','Tomorrow Media: дождаться комментария; проверить прежние демонстрации.',[7,67,20,7]),
    look('Окно','Дождь не прекращается. На улице почти никого.',[10,2,23,48]),
    look('Ящик стола','Канцелярия и запасная ручка. Остатки вчерашнего рабочего дня.'),
    look('Кружка','Кофе давно остыл.',[79,65,11,11])
  ].filter(Boolean);
  if (location === 'L02') return [
    action('Нора Чен',() => nora(game),[1,43,29,31]),
    action('Архив «Пульса»',() => dialog('Архив «Пульса»',btn('Исправления и опровержения',() => game.openEvidence('U05'))),[34,12,30,58]),
    !state.flags.catMoved && action('Соня',() => cat(game),[73,29,26,14]),
    action('МФУ и бумаги',() => state.flags.catMoved ? game.openEvidence('U04','physical') : edge(game),[70,43,29,26]),
    look('Старые распечатки','Сводки за прошлую неделю и распечатанный график дежурств.')
  ].filter(Boolean);
  return [
    action('Шкафчик с кормом',() => food(game),[25,46,15,37]),
    action('Миска',() => bowl(game),[85,85,14,10]),
    look('Чайник','Остался на подставке. Вода уже холодная.',[14,34,11,13]),
    look('Часы',() => 'В редакции ' + state.storyTime.slice(11,16) + '.')
  ];
}

const handsetIcon = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#102c22" d="M7.1 3.2c.4-.2.9 0 1.1.4l2.2 4.1c.2.4.1.8-.2 1.1l-1.6 1.6a15 15 0 0 0 5 5l1.6-1.6c.3-.3.7-.4 1.1-.2l4.1 2.2c.4.2.6.7.4 1.1l-1.2 3.2c-.2.5-.7.8-1.2.8C10 20.9 3.1 14 3.1 5.6c0-.5.3-1 .8-1.2l3.2-1.2Z"/></svg>'
);

function phone(game, view = 'contact') {
  const {state} = game;
  const calling = view === 'calling';
  const missed = view === 'missed';
  const newMail = state.flags.wardCalled && !state.flags.warningRead;
  const screen = node('div',{class:'phone-screen'},
    node('div',{class:'phone-status-bar'},
      node('time',{datetime:state.storyTime},state.storyTime.slice(11,16)),
      btn('×',closeDialog,{class:'phone-close','aria-label':'Закрыть окно'})),
    node('div',{class:'phone-contact'},
      node('div',{class:'phone-avatar','aria-hidden':'true'},'МУ'),
      node('h3',{tabindex:'-1','aria-describedby':'phone-call-status'},'Марк Уорд'),
      node('p',{class:'phone-call-status',id:'phone-call-status'},
        calling ? 'Вызов…' : missed ? 'Нет ответа' : 'Инспектор')),
    node('div',{class:'phone-actions'},
      view === 'contact' && [
        state.flags.wardCalled && p('23:48 · исходящий, без ответа','muted'),
        node('button',{type:'button',class:'phone-call','aria-label':state.flags.wardCalled ? 'Повторить вызов' : 'Вызов',
          onclick:() => callWard(game)},node('img',{src:handsetIcon,alt:''})),
        p(state.flags.wardCalled ? 'Повторить вызов' : 'Вызов','phone-call-label')
      ],
      calling && node('div',{class:'phone-ringing','aria-hidden':'true'},node('span'),node('span'),node('span')),
      missed && [
        p('Марк, перезвони. Мне нужно выяснить, откуда у журналистов сведения о происшествии, которого ещё не было.','phone-reaction'),
        newMail && btn('Открыть новое письмо',() => game.openEvidence('U06'),{class:'phone-mail'}),
        btn('Вернуться к телефону',() => phone(game),{class:'phone-link'})
      ],
      view === 'contact' && newMail && btn('Прочитать новое письмо',() => game.openEvidence('U06'),{class:'phone-link'})),
    node('div',{class:'phone-home','aria-hidden':'true'}));
  dialog('Телефон',screen);
  screen.querySelector('h3').focus({preventScroll:true});
  return screen;
}

function callWard(game) {
  const {state} = game;
  if (!state.flags.wardCalled) {
    state.flags.wardCalled = true;
    add(state.observations,'O01');
    advanceTime(state,1,'S02');
    record(state,'ward','Вызов Марку Уорду не принят.');
    game.refresh();
  }
  const screen = phone(game,'calling');
  setTimeout(() => {
    if (screen.isConnected && screen.closest('dialog')?.open) phone(game,'missed');
  },950);
}

function cat(game) {
  game.state.flags.sawInviteEdge = true;
  game.save();
  dialog('Соня',p('Соня приоткрывает один глаз и устраивается ещё удобнее. Под лапой виден угол бумаги.'),
    row(btn('Осмотреть край бумаги',() => edge(game)),
      btn('Погладить',() => dialog('Соня',p('Соня мурлычет, так и не сдвинувшись с места.'),btn('Осмотреть край бумаги',() => edge(game)))),
      btn('Оставить в покое',closeDialog)));
}

function edge(game) {
  game.state.flags.sawInviteEdge = true;
  record(game.state,'invite-edge','Под лапой Сони виден край бумаги с логотипом Tomorrow Media.');
  game.save();
  dialog('Бумага под лапой Сони',p('На краю листа виден логотип Tomorrow Media.'),
    line('Алекс','Отлично. Единственный человек в редакции, который действительно контролирует доступ к документам, — кошка.'),
    row(btn('Спросить Нору',() => nora(game)),
      btn('Пойти на кухню',() => {closeDialog(); game.visit('L03');})));
}

function food(game) {
  const {state} = game;
  dialog('Шкафчик с кормом',
    p(state.flags.catMoved ? 'Корм уже у Сони.' : state.inventory.includes('catfood') ? 'Пакетик в инвентаре.' : 'На полке пакетик кошачьего корма.'),
    !state.flags.catMoved && !state.inventory.includes('catfood') && btn('Взять пакетик',() => {
      add(state.inventory,'catfood');
      record(state,'catfood','Взят пакетик корма для Сони.');
      game.refresh();
      dialog('Инвентарь',p('Пакетик корма взят.'),btn('Осмотреть миску',() => bowl(game)));
    }));
}

export function bowl(game) {
  const {state} = game;
  dialog('Миска',
    p(state.flags.catMoved ? 'Соня ест корм. Принтер свободен.' : 'Соня обычно приходит сюда на шорох пакетика.'),
    state.location === 'L03' && state.inventory.includes('catfood') && btn('Использовать корм у миски',() => {
      state.inventory = state.inventory.filter(item => item !== 'catfood');
      state.flags.catMoved = true;
      record(state,'cat-moved','Соня ушла с принтера к миске.');
      game.refresh();
      dialog('Миска',p('Соня спрыгнула с принтера и пришла на кухню.'),
        btn('Вернуться в редакцию',() => {closeDialog();game.visit('L02');}));
    },{class:'primary'}));
}

export function desktop(game) {
  return [title('Рабочий стол','Редакционный компьютер'),
    node('div',{class:'app-grid'},
      box(node('h2',{},'Почта'),row(
        btn('Входящие',() => dialog('Входящие',row(btn('Посмотри, что выйдет завтра',() => openMail(game)),btn('Не игнорируй',() => game.openEvidence('U06')),
          game.state.flags.inviteDigital && btn('Пересланное приглашение',() => game.openEvidence('U04','digital'))))),
        btn('Исходящие',() => outgoing(game)))),
      box(node('h2',{},'Мои материалы'),btn('Папка Tomorrow Media',() =>
        dialog('Мои материалы / Tomorrow Media',btn('Черновик интервью',() => game.openEvidence('U02'))))),
      box(node('h2',{},'Внутренний архив'),btn('Исправления и опровержения',() => game.openEvidence('U05'))),
      box(node('h2',{},'Браузер'),btn('Открыть страницы',() => game.go('browser'))),
      box(node('h2',{},'RavenNet'),btn('Открыть ленту',() => game.go('social'))),
      box(node('h2',{},'Блокнот'),btn('Рабочие заметки',() => game.go('journal','notes')))),
    btn('Вернуться к рабочему месту',() => game.visit('L01'))];
}

function outgoing(game) {
  const result = node('div',{'aria-live':'polite'},btn('Запрос комментария',() => game.openEvidence('U03')));
  const field = node('input',{type:'search',placeholder:'Tomorrow Media',oninput:event => {
    const query = event.target.value.trim().toLowerCase();
    result.replaceChildren('tomorrow media запрос комментария'.includes(query)
      ? btn('Запрос комментария',() => game.openEvidence('U03')) : p('Писем не найдено.'));
  }});
  dialog('Исходящие',node('label',{class:'field'},'Фильтр писем',field),result);
}
