import {livePosts, requiredPosts} from './state.js';
import {collectPost, goBrowser} from './evidence.js';
import {box, btn, image, node, normalize, p, prettyTime, row, title} from './ui.js';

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

export function network(game, route = {}) {
  const {state,social} = game;
  if (!state.flags.warningRead) return [title('RavenNet'),p('Лента пока недоступна.')];
  const posts = livePosts(social.posts,state);
  const post = route?.snapshot ? state.socialSnapshots.find(item => item.versionId === route.snapshot)
    : posts.find(item => item.id === route?.post);
  const profile = social.profiles[route?.profile];
  const tabs = row(btn('Лента',() => game.go('social')), btn('Сохранённые',() => game.go('social',{saved:true})),
    btn('Рабочий стол',() => game.go('desktop')));
  const header = [title('RavenNet','Рейвенпорт'),tabs];
  if (post) {
    if (requiredPosts.includes(post.id)) collectPost(game,post);
    return [...header,showPost(game,post,route?.snapshot)];
  }
  if (route?.saved) return [...header,node('h2',{},'Сохранённые публикации'),
    state.socialSnapshots.length ? state.socialSnapshots.map(item => postCard(game,item,item.versionId)) : p('Публикации пока не сохранены.','muted')];
  if (profile) return [...header,box(node('h2',{},profile.name),p('@' + profile.id + ' · ' + profile.kind,'muted')),
    posts.filter(item => item.authorId === profile.id).map(item => postCard(game,item))];

  const feed = node('div',{class:'feed'});
  const info = node('p',{role:'status',class:'muted'});
  const field = node('input',{type:'search',placeholder:'Редактор, @tomorrow, #Горизонт',maxlength:'120'});
  const date = node('input',{type:'date','aria-label':'Дата публикации'});
  const filter = () => {
    game.socialSearch = {query:field.value,date:date.value};
    const matches = searchPosts(posts,social.profiles,field.value,date.value);
    feed.replaceChildren(...matches.map(item => postCard(game,item)));
    info.textContent = matches.length ? 'Публикаций: ' + matches.length : 'Публикаций по этому запросу нет.';
  };
  field.value = game.socialSearch?.query ?? '';
  date.value = game.socialSearch?.date ?? '';
  field.addEventListener('input',filter);
  date.addEventListener('change',filter);
  filter();
  return [...header,
    node('div',{class:'network-layout'},node('section',{},
      node('form',{class:'search-bar',onsubmit:event => {event.preventDefault();filter();}},
        node('label',{class:'field'},'Поиск по ленте',field),node('label',{class:'field'},'Дата',date),node('button',{type:'submit'},'Найти')),
      info,feed),
      node('aside',{class:'profile-list'},node('h2',{},'Профили'),
        Object.values(social.profiles).map(person => btn(person.name.split(' · ')[0],() => game.go('social',{profile:person.id})))) )];
}

function postCard(game,post,snapshot) {
  const profile = post.author ?? game.social.profiles[post.authorId];
  return node('article',{class:'post'},
    node('div',{class:'post-meta'},node('strong',{},profile.name.split(' · ')[0]),p('@' + post.authorId + ' · ' + prettyTime(post.publishedAt),'muted')),
    p(post.text),row(btn('Открыть публикацию @' + post.authorId,() => game.go('social',snapshot ? {snapshot} : {post:post.id}))));
}

function showPost(game,post,snapshot) {
  const profile = post.author ?? game.social.profiles[post.authorId];
  const source = game.social.posts.find(item => item.id === post.sourceId);
  const sourceSnapshot = game.state.socialSnapshots.find(item => item.id === post.sourceId);
  const saved = game.state.socialSnapshots.some(item => item.versionId === post.versionId);
  return node('article',{class:'post post-detail'},
    node('h2',{},profile.name.split(' · ')[0]),p('@' + post.authorId + ' · ' + prettyTime(post.publishedAt),'muted'),
    snapshot && p('Сохранённая копия','eyebrow'),
    post.editedAt && p('Изменено ' + prettyTime(post.editedAt),'muted'),p(post.text),
    post.attachments.map(media => node('figure',{},image('ravennet/' + media.asset,media.alt),
      media.caption && node('figcaption',{},media.caption))),
    row(btn('Профиль @' + profile.id,() => game.go('social',{profile:profile.id})),
      source && btn((post.kind === 'repost' ? 'Репост из ' : 'Источник: ') +
        game.social.profiles[source.authorId].name.split(' · ')[0],() => game.go('social',
          snapshot && sourceSnapshot ? {snapshot:sourceSnapshot.versionId} : {post:source.id})),
      post.id === 'R04' && btn('Объявление комплекса',() => goBrowser(game,'O02')),
      saved ? p('В архиве улик','muted') : btn('Сохранить в материалы',() => {collectPost(game,post);game.refresh();}),
      btn('Проверить источники на доске',() => game.go('board','F05'))),
    post.comments.length ? node('details',{},node('summary',{},'Комментарии (' + post.comments.length + ')'),
      post.comments.map(comment => box(
        btn('@' + comment.authorId,() => game.go('social',{profile:comment.authorId})),p(comment.time,'muted'),p(comment.text))))
      : p('Комментариев пока нет.','muted'));
}
