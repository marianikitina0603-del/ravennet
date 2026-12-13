import {livePosts, requiredPosts} from './state.js';
import {collectPost, goBrowser} from './evidence.js';
import {box, btn, byId, image, node, normalize, p, phoneFrame, prettyTime, row, title} from './ui.js';

export function searchPosts(posts, profiles, query, date = '') {
  const clean = normalize(query);
  return posts.filter(post => {
    if (date && post.publishedAt.slice(0,10) !== date) return false;
    if (clean.startsWith('@')) return normalize('@' + post.authorId).includes(clean);
    if (clean.startsWith('#')) return post.tags.some(tag => normalize(tag).includes(clean.slice(1).trim()));
    const area = normalize([post.text,post.authorId,profiles[post.authorId]?.name,...post.tags].join(' '));
    return area.includes(clean);
  });
}

export function network(game, route) {
  const {state,social} = game;
  if (!state.flags.warningRead) return [title('RavenNet'),p('Лента пока недоступна.')];
  const posts = livePosts(social.posts,state);
  const post = route?.snapshot ? state.socialSnapshots.find(item => item.versionId === route.snapshot)
    : posts.find(item => item.id === route?.post);
  const profile = social.profiles[route?.profile];

  let contents;
  if (post) {
    if (requiredPosts.includes(post.id)) collectPost(game,post);
    contents = showPost(game,post,route.snapshot,posts);
  } else if (profile) {
    contents = [
      node('header',{class:'network-profile'},node('h2',{},profile.name),p('@' + profile.id + ' · ' + profile.kind,'muted')),
      posts.filter(item => item.authorId === profile.id).map(item => postCard(game,item))
    ];
  } else if (route?.saved) {
    contents = state.socialSnapshots.length ? state.socialSnapshots.map(item => postCard(game,item,item.versionId))
      : p('Публикации пока не сохранены.','network-empty');
  } else if (route?.profiles) {
    contents = node('ul',{class:'network-profiles'},Object.values(social.profiles).map(person =>
      node('li',{},btn([avatar(person),node('span',{},node('strong',{},person.name.split(' · ')[0]),p('@' + person.id,'muted'))],
        () => openOnPhone(game,{profile:person.id}),{'aria-label':'Профиль @' + person.id}))));
  } else {
    contents = feed(game,posts);
  }

  const root = (label,isCurrent,destination) => btn(label,() => {
    game.socialHistory = [];
    game.go('social',destination);
  },{'aria-current':isCurrent ? 'page' : null});
  const screen = phoneFrame(state.storyTime,() => leaveNetwork(game),
    node('header',{class:'network-header'},
      (post || profile) && btn('←',() => backOnPhone(game),{class:'network-back','aria-label':'Назад в RavenNet'}),
      node('h1',{tabindex:'-1'},'RavenNet')),
    node('div',{class:'network-scroll',id:'ravennet-scroll'},contents),
    node('nav',{class:'network-tabs','aria-label':'Разделы RavenNet'},
      root('Лента',!route,null),
      root('Профили',route?.profiles || Boolean(profile),{profiles:true}),
      root('Сохранённые',route?.saved || Boolean(route?.snapshot),{saved:true})));
  screen.classList.add('phone-network');
  return node('section',{class:'phone-device','aria-label':'Телефон · RavenNet'},screen);
}

function leaveNetwork(game) {
  const origin = game.socialOrigin ?? {view:'scene',route:null};
  game.go(origin.view,origin.route);
}

function openOnPhone(game,route) {
  (game.socialHistory ??= []).push({
    route:game.route,
    scroll:byId('ravennet-scroll').scrollTop,
    postButton:document.activeElement?.dataset.postButton
  });
  game.go('social',route);
}

function backOnPhone(game) {
  const previous = game.socialHistory?.pop();
  game.go('social',previous?.route ?? (game.route?.snapshot ? {saved:true} : null));
  if (!previous) return;
  const scroll = byId('ravennet-scroll');
  scroll.scrollTop = previous.scroll;
  if (previous.postButton) {
    scroll.querySelector('[data-post-button="' + CSS.escape(previous.postButton) + '"]')?.focus({preventScroll:true});
  }
}

function feed(game, posts) {
  const stream = node('div',{class:'feed'});
  const info = node('p',{role:'status',class:'muted'});
  const field = node('input',{type:'search',placeholder:'Редактор, @tomorrow, #Горизонт',maxlength:'120'});
  const date = node('input',{type:'date','aria-label':'Дата публикации'});
  const filter = () => {
    game.socialSearch = {query:field.value,date:date.value};
    const matches = searchPosts(posts,game.social.profiles,field.value,date.value);
    stream.replaceChildren(...matches.map(item => postCard(game,item)));
    info.textContent = matches.length ? 'Публикаций: ' + matches.length : 'Публикаций по этому запросу нет.';
  };
  field.value = game.socialSearch?.query ?? '';
  date.value = game.socialSearch?.date ?? '';
  field.addEventListener('input',filter);
  date.addEventListener('change',filter);
  filter();
  return [
    node('details',{class:'network-search',open:Boolean(field.value || date.value)},node('summary',{},'Поиск по ленте'),
      node('form',{onsubmit:event => {event.preventDefault();filter();}},
        node('label',{class:'field'},'Запрос',field),node('label',{class:'field'},'Дата',date),
        node('button',{type:'submit'},'Найти'),info)),
    stream
  ];
}

function avatar(profile) {
  const initials = profile.name.split(' · ')[0].split(/\s+/).slice(0,2).map(word => word[0]).join('');
  return node('span',{class:'network-avatar','aria-hidden':'true'},initials.toUpperCase());
}

function authorLine(game, post) {
  const profile = post.author ?? game.social.profiles[post.authorId];
  return node('div',{class:'post-meta'},
    avatar(profile),
    node('div',{},
      btn(profile.name.split(' · ')[0],() => openOnPhone(game,{profile:profile.id}),
        {class:'network-text-button','aria-label':'Профиль @' + profile.id}),
      p('@' + post.authorId + ' · ' + prettyTime(post.publishedAt),'muted')));
}

function postBody(post) {
  return [
    p(post.text,'post-text'),
    post.attachments.map(media => node('figure',{},image('ravennet/' + media.asset,media.alt),
      media.caption && node('figcaption',{},media.caption)))
  ];
}

function postCard(game,post,snapshot) {
  return node('article',{class:'post'},
    authorLine(game,post),postBody(post),
    btn('Открыть публикацию',() => openOnPhone(game,snapshot ? {snapshot} : {post:post.id}),{
      class:'network-text-button',
      'aria-label':'Открыть публикацию @' + post.authorId,
      'data-post-button':post.versionId
    }));
}

function showPost(game,post,snapshot,posts) {
  const sourceSnapshot = game.state.socialSnapshots.find(item => item.id === post.sourceId);
  const source = snapshot && sourceSnapshot ? sourceSnapshot : posts.find(item => item.id === post.sourceId);
  const saved = game.state.socialSnapshots.some(item => item.versionId === post.versionId);
  const mark = () => node('p',{class:'muted',tabindex:'-1',role:'status'},'В архиве улик');
  return node('article',{class:'post post-detail'},
    authorLine(game,post),
    snapshot && p('Сохранённая копия','eyebrow'),
    post.editedAt && p('Изменено ' + prettyTime(post.editedAt),'muted'),
    postBody(post),
    row(source && btn((post.kind === 'repost' ? 'Репост из ' : 'Источник: ') +
        game.social.profiles[source.authorId].name.split(' · ')[0],() => openOnPhone(game,
          source === sourceSnapshot ? {snapshot:source.versionId} : {post:source.id})),
      post.id === 'R04' && btn('Объявление комплекса',() => goBrowser(game,'O02')),
      saved ? mark() : btn('Сохранить в материалы',event => {
        collectPost(game,post);
        const status = mark();
        event.currentTarget.replaceWith(status);
        status.focus({preventScroll:true});
      }),
      btn('Проверить источники на доске',() => game.go('board','F05'))),
    post.comments.length ? node('details',{class:'post-comments'},node('summary',{},'Комментарии (' + post.comments.length + ')'),
      post.comments.map(comment => box(
        btn('@' + comment.authorId,() => openOnPhone(game,{profile:comment.authorId}),{class:'network-text-button'}),
        p(comment.time,'muted'),p(comment.text))))
      : p('Комментариев пока нет.','muted'));
}
