export const byId = id => document.getElementById(id);

export function node(tag, attrs = {}, ...children) {
  const item = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) item.addEventListener(key.slice(2).toLowerCase(), value);
    else item.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child !== null && child !== undefined && child !== false) item.append(child);
  }
  return item;
}

export const p = (text, className) => node('p', {class: className}, text);
export const btn = (label, action, attrs = {}) =>
  node('button', {type: 'button', onclick: action, ...attrs}, label);
export const row = (...children) => node('div', {class: 'actions'}, children);
export const box = (...children) => node('section', {class: 'panel'}, children);
export const section = (title, ...children) => node('section', {class: 'section'}, node('h2', {}, title), children);
export const title = (text, sub) => node('div', {class: 'view-title'}, node('h1', {tabindex: '-1'}, text), sub && p(sub, 'muted'));

export function image(path, alt, attrs = {}) {
  return node('img', {src: './assets/' + path + '.webp', alt, loading: 'lazy', ...attrs,
    onerror: event => {
      const img = event.currentTarget;
      if (alt) img.replaceWith(p(alt, 'media-fallback'));
      else img.remove();
    }
  });
}

export function select(label, options, value, change) {
  const control = node('select', {'aria-label': label, onchange: e => change(e.target.value)},
    options.map(([key, text]) => node('option', {value: key}, text)));
  control.value = value ?? '';
  return node('label', {class: 'field'}, label, control);
}

export function dialog(titleText, ...contents) {
  const modal = byId('dialog');
  byId('dialog-title').textContent = titleText;
  byId('dialog-content').replaceChildren(...contents.flat(Infinity).filter(Boolean));
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  byId('dialog-title').focus();
}

export function closeDialog() {
  const modal = byId('dialog');
  if (modal.open) modal.close();
}

export function phoneFrame(storyTime, close, ...contents) {
  return node('div',{class:'phone-screen'},
    node('div',{class:'phone-status-bar'},
      node('time',{datetime:storyTime},storyTime.slice(11,16)),
      btn('×',close,{class:'phone-close','aria-label':'Закрыть окно'})),
    contents,
    node('div',{class:'phone-home','aria-hidden':'true'}));
}

export const prettyTime = value => value ? value.slice(8,10) + '.' + value.slice(5,7) + '.' + value.slice(0,4)
  + (value.length > 10 ? ', ' + value.slice(11,16) : '') : '';

export const normalize = value => value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ');
