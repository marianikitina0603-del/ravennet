import {board, noteForm} from './board.js';
import {hint,nextHint,line,record} from './dialogue.js';
import {openEvidence,browse,evidenceList} from './evidence.js';
import {network} from './ravennet.js';
import {bowl,phone,scene} from './scene.js';
import {desktop} from './desktop.js';
import {advanceTime,add,missingSteps,newState,publishedChapter,SAVE_KEY} from './state.js';
import {maxSaveSize,readSettings,restore,writeSettings} from './persistence.js';
import {box, btn, byId, closeDialog, dialog, node, p, row, section, select, title, prettyTime} from './ui.js';

const read = async path => {
  const result = await fetch(new URL('../data/' + path,import.meta.url));
  if (!result.ok) throw new Error('Не удалось загрузить материалы главы.');
  return result.json();
};
const main = byId('screen');
const header = byId('header');

async function start() {
  const manifest = await read('manifest.json');
  const opening = manifest.chapters.find(entry => entry.id === 1);
  const [content, pages, social] = await Promise.all([read(opening.content),read(opening.pages),read(opening.social)]);
  const game = {
    manifest,content,pages,social,state:null,settings:readSettings(),view:'menu',route:null,active:false,
    settingsReturn:'menu',
    save() {
      if (!game.state) return;
      try {
        localStorage.setItem(SAVE_KEY,JSON.stringify(game.state));
        byId('storage-status').textContent = '';
      } catch {
        byId('storage-status').textContent = 'Автосохранение недоступно. Экспортируй прогресс в настройках или журнале.';
      }
    },
    go(view,route = null,focus = true) {
      if (view === 'settings' && game.view !== 'settings') game.settingsReturn = game.view;
      if (view === 'social' && game.view !== 'social' && game.view !== 'settings') {
        game.socialOrigin = {view:game.view,route:game.route};
        game.socialHistory = [];
      }
      if (view === 'browser') {
        if (game.view !== 'browser') game.browserTrail = {pages:[route],index:0};
        else {
          const trail = game.browserTrail;
          if (trail.pages[trail.index] !== route) {
            trail.pages.splice(trail.index + 1,Infinity,route);
            trail.index++;
          }
        }
      }
      const workstation = view === 'desktop' || (view === 'browser' && route !== 'U01');
      if (workstation && game.state?.flags.warningRead) {
        game.state.location = 'L04';
        game.save();
      }
      game.view = view; game.route = route; render(game,focus);
    },
    visit(location) {
      game.state.location = location;
      game.save();
      game.go('scene');
    },
    refresh() {
      const current = document.activeElement;
      const keep = main.contains(current);
      const label = current?.getAttribute('aria-label') ?? current?.textContent;
      game.save();
      render(game,false);
      if (keep && !byId('dialog').open) {
        const match = [...main.querySelectorAll('button,select,input')].find(item =>
          (item.getAttribute('aria-label') ?? item.textContent) === label && !item.disabled);
        (match ?? main.querySelector('h1'))?.focus({preventScroll:true});
      }
    },
    openEvidence(id,source) { openEvidence(game,id,source); }
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) game.state = restore(raw,content,social,pages,manifest);
  } catch {
    byId('storage-status').textContent = 'Автосохранение не удалось прочитать. Можно импортировать копию через настройки.';
  }
  applySettings(game);
  game.go('menu');
}

function render(game,focus) {
  const {state} = game;
  const free = game.active && state?.flags.warningRead;
  const views = {
    menu, scene, desktop, browser:browse, evidence:evidenceList, social:network, board, journal, inventory, settings, decision, finale
  };
  main.className = 'frame ' + (game.view === 'menu' ? 'cover-screen' : '');
  main.replaceChildren(...[views[game.view](game,game.route)].flat(Infinity).filter(Boolean));
  header.replaceChildren(...[node('div',{class:'masthead'},
    btn('Некролог на завтра',() => game.go('menu'),{class:'brand'}),
    game.active && game.view !== 'menu' && p(
      (state.storyTime.slice(8,10) === '12' ? '12 декабря' : '13 декабря') + ' · ' + state.storyTime.slice(11,16),'clock')),
    free && game.view !== 'menu' && node('nav',{'aria-label':'Разделы расследования',class:'nav'},
      btn('Места',() => game.visit(state.location === 'L04' ? 'L01' : state.location),{'aria-current':game.view === 'scene' ? 'page' : null}),
      btn('Телефон',() => phone(game),{'aria-current':game.view === 'social' ? 'page' : null}),
      ...[['desktop','Компьютер'],['evidence','Улики'],['board','Доска'],['journal','Журнал'],['inventory','Инвентарь'],['settings','Настройки']]
        .map(([view,label]) => btn(label,() => game.go(view),{'aria-current':game.view === view ? 'page' : null}))),
    game.active && !free && game.view !== 'menu' && node('nav',{'aria-label':'Игра',class:'nav'},btn('Настройки',() => game.go('settings')))].filter(Boolean));
  if (focus) (main.querySelector('[data-message-heading]') ?? main.querySelector('[data-view-focus]') ??
    main.querySelector('h1'))?.focus({preventScroll:true});
}

function resume(game) {
  game.active = true;
  if (game.state.flags.chapter1Complete) game.go('finale');
  else game.go(game.state.location === 'L04' ? 'desktop' : 'scene');
}

function menu(game) {
  const startNew = () => {
    closeDialog();
    game.catalogState = null;
    game.state = newState();game.active = true;
    game.save();game.go('scene');
  };
  return node('section',{class:'cover'},
    node('div',{class:'cover-content'},
      p('Глава I · Завтрашний выпуск','eyebrow'),
      node('h1',{tabindex:'-1'},'Некролог',node('br',{}),'на завтра'),
      p('Фабрика будущего','subtitle'),
      p('Рейвенпорт, 23:47. В редакцию «Пульса» приходит ссылка на новость, которая выйдет утром. В заголовке — имя Алекса Рейна.'),
      row(game.state && btn('Продолжить',() => resume(game),{class:'primary'}),
        btn('Новая игра',() => game.state ? dialog('Начать заново?',
          p('Новая игра заменит сохранённое расследование.'),row(btn('Экспортировать прежний прогресс',() => exportSave(game)),
            btn('Подтвердить новую игру',startNew,{class:'primary'}),btn('Отмена',closeDialog))) : startNew(),
        {class:game.state ? '' : 'primary'}),
        btn('Настройки',() => game.go('settings'))),
      p('Персонажи, организации и события вымышлены.','fiction')));
}

function journal(game, tab) {
  const {state} = game;
  return [title('Журнал'),row(btn('События',() => game.go('journal')),btn('Рабочие заметки',() => game.go('journal','notes')),
    btn('Подсказка к делу',() => hint(game,nextHint(game))),btn('Экспортировать сохранение',() => exportSave(game))),
    tab === 'notes' ? section('Рабочие заметки',state.notes.map((text,i) => box(p(text),btn('Удалить заметку',() => {
      state.notes.splice(i,1);game.refresh();
    }))),noteForm('Добавить заметку',text => {
      if (state.notes.length < 100) add(state.notes,text);
      game.refresh();
    })) : section('Хронология',state.dialogueHistory.length
      ? node('ol',{class:'timeline'},[...state.dialogueHistory].reverse().map(item =>
        node('li',{},p(prettyTime(item.time),'muted'),p(item.text)))) : p('Записей пока нет.','muted'))];
}

function inventory(game) {
  return [title('Инвентарь'),game.state.inventory.includes('catfood') ?
    box(p('Пакетик кошачьего корма'),game.state.location === 'L03' ? btn('Использовать у миски',() => bowl(game)) :
      btn('Перейти на кухню',() => game.visit('L03'))) : p('В инвентаре пока пусто.','muted')];
}

function decision(game) {
  const {state} = game;
  if (state.flags.chapter1Complete) return finale(game);
  const missing = missingSteps(state,game.content);
  const verify = () => {
    if (missing.length) {
      dialog('Дело ещё открыто',node('ul',{},missing.map(step => node('li',{},step))),
        btn('Вернуться к расследованию',closeDialog));
      return;
    }
    state.flags.chapter1Complete = true;
    state.nextChapter = 2;
    advanceTime(state,4,'S10');
    state.chapter1Result = {storyTime:state.storyTime,findings:[...state.findings],legacy:false};
    record(state,'chapter1-complete','Выбрано расследование предыдущей демонстрации в городском медиаархиве.');
    game.save();game.go('finale');
  };
  return [title('Следующий шаг'),box(p('Как действовать дальше?'),row(
    btn('Проверить предыдущую демонстрацию в медиаархиве',verify,{class:'primary'}),
    btn('Сразу опубликовать обвинение в убийстве',() => {
      state.flags.draftWarningSeen = true;
      record(state,'draft-warning','Обсуждалась возможность обвинительной публикации.');
      game.save();
      dialog('Редакционный черновик',
        line('Нора','У нас нет подтверждений ни убийства, ни автора плана. Сохрани это как гипотезу.'),
        btn('Записать рабочую гипотезу',() => {
          if (state.hypotheses.length < 100) add(state.hypotheses,'Tomorrow Media может быть причастна к угрозе. Версия требует проверки.');
          game.save();closeDialog();game.go('board','overview');
        }));
    }),
    btn('Немедленно отправиться в «Горизонт»',() => {
      state.flags.venueDeferred = true;
      record(state,'venue-deferred','Поездка в выставочный комплекс отложена.');
      game.save();
      dialog('Поездка отложена',line('Алекс','Предварительный показ только утром. Сейчас есть время проверить архив.'));
    }))),missing.length > 0 && btn('Что ещё проверить?',() => hint(game,nextHint(game)))];
}

async function continueChapter(game) {
  try {
    const module = await publishedChapter(game.manifest,game.state.nextChapter,
      entry => import(new URL('../' + entry.module,import.meta.url).href));
    if (!module) return dialog('Архив несбывшегося',p('Глава II ещё не опубликована.'));
    await module.resume(game,game.state);
  } catch {
    dialog('Архив несбывшегося',p('Продолжение временно недоступно. Материалы расследования сохранены.'));
  }
}

function finale(game) {
  return [title('Глава I завершена','13 декабря 2026 года · 00:20'),
    node('div',{class:'finale panel'},
      line('Алекс','Если они уже показывали эту систему раньше, значит, есть материалы, которые не зависят от сегодняшнего письма.'),
      line('Нора','Начнём с архива. Сохрани всё, что у нас есть.'),
      line('Алекс','Сегодня в восемь они собираются сообщить городу, что я умер. Посмотрим, что они сообщали раньше.'),
      node('h2',{},'Следующая глава · Архив несбывшегося'),
      row(btn('Продолжить расследование',() => continueChapter(game),{class:'primary'}),
        btn('Вернуться к материалам',() => game.go('evidence')),btn('В меню',() => game.go('menu')),
        btn('Экспортировать сохранение',() => exportSave(game))))];
}

function exportSave(game) {
  const blob = new Blob([JSON.stringify(game.state,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = node('a',{href:url,download:'necrolog-save.json'});
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

function settings(game) {
  const pref = game.settings;
  const change = (key,value) => {
    pref[key] = value;writeSettings(pref);applySettings(game);
  };
  const toggle = (label,key) => node('label',{class:'choice'},
    node('input',{type:'checkbox',checked:pref[key],onchange:event => {
      change(key,event.target.checked);
      if (key === 'sound') rain(pref);
    }}),label);
  const file = node('input',{type:'file',accept:'.json,application/json',onchange:async event => {
    const selected = event.target.files[0];
    event.target.value = '';
    if (!selected) return;
    try {
      if (selected.size > maxSaveSize) throw new Error('Файл сохранения слишком большой.');
      const candidate = restore(await selected.text(),game.content,game.social,game.pages,game.manifest);
      dialog('Восстановить расследование?',p('Импорт заменит текущий прогресс.'),row(
        btn('Импортировать',() => {
          closeDialog();game.state = candidate;game.save();resume(game);
        },{class:'primary'}),btn('Отмена',closeDialog)));
    } catch (error) {
      dialog('Сохранение не загружено',p(error instanceof SyntaxError ? 'Файл не является корректным JSON.' : error.message));
    }
  }});
  return [title('Настройки'),box(toggle('Звук дождя','sound'),
    node('label',{class:'field'},'Громкость',node('input',{type:'range',min:0,max:100,value:pref.volume,
      oninput:event => {change('volume',Number(event.target.value));rain(pref,false);}})),
    toggle('Анимация интерфейса','motion'),toggle('Подсветка предметов на сцене','hotspots'),
    select('Размер текста',[[16,'Обычный'],[18,'Крупный'],[20,'Очень крупный']],pref.fontSize,value => change('fontSize',Number(value)))),
    section('Сохранение',game.state && btn('Экспортировать сохранение',() => exportSave(game)),
      node('label',{class:'field'},'Загрузить сохранение JSON',file)),
    btn('Назад',() => game.go(game.settingsReturn))];
}

function applySettings(game) {
  document.documentElement.style.fontSize = game.settings.fontSize + 'px';
  document.documentElement.dataset.motion = game.settings.motion ? 'on' : 'off';
  rain(game.settings,false);
}

let audioContext;
let rainGain;
function rain(settings,allowStart = true) {
  if (!audioContext && settings.sound && allowStart && 'AudioContext' in window) {
    audioContext = new AudioContext();
    const length = audioContext.sampleRate * 3;
    const buffer = audioContext.createBuffer(1,length,audioContext.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i=0;i<length;i++) channel[i] = Math.random() * 2 - 1;
    const source = audioContext.createBufferSource();
    source.buffer = buffer;source.loop = true;
    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';filter.frequency.value = 1400;
    rainGain = audioContext.createGain();
    source.connect(filter).connect(rainGain).connect(audioContext.destination);
    source.start();
  }
  if (audioContext) {
    rainGain.gain.setTargetAtTime(settings.sound ? settings.volume / 900 : 0,audioContext.currentTime,0.12);
    if (settings.sound && allowStart) audioContext.resume().catch(() => {});
  }
}
document.addEventListener('pointerdown',() => {
  if (!audioContext) rain(readSettings());
},{once:true});

start().catch(() => {
  main.replaceChildren(title('Редакция недоступна'),
    p('Материалы не загрузились. Открой игру через GitHub Pages или локальный HTTP-сервер и обнови страницу.'));
});
