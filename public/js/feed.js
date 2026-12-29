const topics = ['Projects', 'Design', 'Data', 'Backend', 'General'];
let tab = params.get('tab') || 'explore';
const query = params.get('q')?.trim() || '';
let feedVersion = 0,
  displayed = 0,
  previewUrl,
  peopleVersion = 0;
function ago(date) {
  const stamp = new Date(date.replace(' ', 'T') + 'Z');
  const mins = Math.floor((Date.now() - stamp) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return mins + 'm ago';
  if (mins < 1440) return Math.floor(mins / 60) + 'h ago';
  return stamp.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function follow(u) {
  if (u.id === me?.id) return '';
  return `<button data-act="follow" data-id="${u.id}" aria-pressed="${u.isFollowing}" class="follow ${u.isFollowing ? 'secondary' : ''}">${u.isFollowing ? 'Unfollow' : 'Follow'}</button>`;
}
function people(users) {
  return (
    users.map((u) => `<div class="row spread">${person(u)}${follow(u)}</div>`).join('') ||
    '<p class="muted">No people to show.</p>'
  );
}
async function suggestions() {
  const version = ++peopleVersion;
  const q = $('#people-search').value.trim();
  const result = await api('users?q=' + encodeURIComponent(q));
  if (version !== peopleVersion) return;
  const list = result.users.filter((u) => u.id !== me?.id);
  $('#suggestions').innerHTML = people(q ? list : list.slice(0, 5));
}
async function sidebar() {
  let delay;
  $('#people-search').oninput = () => {
    clearTimeout(delay);
    delay = setTimeout(() => suggestions().catch((e) => toast(e.message)), 180);
  };
  $('#topics').innerHTML = topics
    .map((name, i) => `<a class="topic t${i}" href="/?q=${name}"># ${name}</a>`)
    .join('');
  await suggestions();
}
function card(p) {
  return `<article class="panel stack" id="post-${p.id}">
 <div class="row spread">${person(p, ago(p.createdAt))}<a class="topic t${topics.indexOf(p.topic)}" href="/?q=${encodeURIComponent(p.topic)}">${esc(p.topic)}</a></div>
 <p class="copy">${esc(p.content)}</p>
 ${p.imageUrl ? `<img class="post-image" loading="lazy" alt="Attachment from @${esc(p.username)}" src="${esc(p.imageUrl)}">` : ''}
 <div class="row reactions">
 <button data-act="like" data-id="${p.id}" aria-pressed="${p.likedByMe}" aria-label="Like post">${icon('heart')}<span>${p.likeCount}</span></button>
 <button data-act="comments" data-id="${p.id}" aria-label="Comments" aria-expanded="false">${icon('message-circle')}<span>${p.commentCount}</span></button>
 <div class="push"></div>
 ${p.userId === me?.id ? `<button data-act="remove" data-id="${p.id}" aria-label="Delete post">${icon('trash-2')}</button>` : ''}
 <button data-act="save" data-id="${p.id}" aria-label="Save post" aria-pressed="${p.savedByMe}">${icon('bookmark')}</button></div>
 <div id="thread-${p.id}" class="discussion" hidden></div></article>`;
}
function drawPage(data, append = false) {
  if (!append) {
    $('#feed').innerHTML = '';
    displayed = 0;
  }
  // New posts can shift an offset page while the reader is browsing.
  const fresh = data.posts.filter((post) => !$('#post-' + post.id));
  displayed += data.posts.length;
  $('#feed').insertAdjacentHTML('beforeend', fresh.map(card).join(''));
  $('#more').hidden = !data.hasMore;
  if (!displayed)
    $('#feed').innerHTML =
      `<div class="empty">${page === 'profile' ? 'No posts yet.' : tab === 'following' ? 'Follow people to see their posts here.' : tab === 'saved' ? 'Bookmark a post to save it here.' : 'No matching posts.'}</div>`;
}
function timeline() {
  return '<section id="feed" aria-live="polite" class="stack"><div class="empty">Loading posts…</div></section><button data-act="more" class="secondary" id="more" hidden>Load more</button>';
}
async function loadPage(append = false) {
  const version = ++feedVersion;
  const offset = append ? displayed : 0;
  const url =
    page === 'profile'
      ? 'users/' + encodeURIComponent(params.get('u')) + '?offset=' + offset
      : 'posts?' + new URLSearchParams({ offset, tab, q: query });
  const data = await api(url);
  if (version === feedVersion) drawPage(data, append);
}
async function discussion(n) {
  const { comments } = await api('posts/' + n + '/comments');
  const box = $('#thread-' + n);
  if (!box) return;
  const button = $('#post-' + n + ' [data-act=comments]');
  button.setAttribute('aria-expanded', 'true');
  button.querySelector('span').textContent = comments.length;
  box.hidden = false;
  box.innerHTML =
    comments
      .map(
        (c) => `<div class="comment">
 <div class="row spread">${person(c, ago(c.createdAt))}
 ${c.userId === me?.id ? `<button class="square danger" aria-label="Delete comment" data-act="deleteComment" data-post="${n}" data-id="${c.id}">${icon('trash-2', 16)}</button>` : ''}</div>
 <p class="copy">${esc(c.content)}</p></div>`,
      )
      .join('') +
    (me
      ? `<form class="row" data-form="reply" data-id="${n}"><input name="content" maxlength="500" required placeholder="Write a comment…" aria-label="Comment"><button class="primary" aria-label="Send comment">${icon('send')}</button></form>`
      : '<a href="/login.html" class="btn secondary">Sign in to comment</a>');
}
function clearFile() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  $('#image').value = '';
  $('#preview').hidden = true;
  $('#preview img').removeAttribute('src');
}
function composer() {
  if (!me)
    return `<section class="panel welcome"><h1>What are you building?</h1><p>Share progress, get feedback and meet other developers.</p><a class="btn primary" href="/register.html">Join Orbit ${icon('arrow-right')}</a></section>`;
  return `<form class="panel composer" data-form="post">
 <div class="row">${avatar(me)}<textarea name="content" required maxlength="500" aria-label="Post content" placeholder="What are you working on?"></textarea></div>
 <div id="preview" hidden><img class="post-image" alt="Attachment preview"><button type="button" class="danger" data-act="clearFile">Remove image</button></div>
 <div class="row spread wrap"><div class="row">
 <select name="topic" aria-label="Post topic">${topics.map((t) => `<option>${t}</option>`).join('')}</select>
 <input id="image" name="image" type="file" accept="image/png,image/webp,image/jpeg" hidden>
 <button type="button" class="square" aria-label="Attach image" title="Attach JPEG, PNG or WebP up to 3 MB" data-act="attach">${icon('image')}</button></div>
 <div class="row"><small id="counter">0 / 500</small><button class="primary">Publish ${icon('send', 16)}</button></div></div></form>`;
}
Object.assign(actions, {
  more: () => loadPage(true),
  find: () => $('#people-search').focus(),
  attach: () => $('#image').click(),
  clearFile,
  follow: async (n) => {
    const result = await api('users/' + n + '/follow', 'POST', {});
    document.querySelectorAll(`[data-act="follow"][data-id="${n}"]`).forEach((b) => {
      b.textContent = result.following ? 'Unfollow' : 'Follow';
      b.classList.toggle('secondary', result.following);
      b.setAttribute('aria-pressed', result.following);
    });
    if (page === 'profile') await refreshProfile();
    else if (tab === 'following') await loadPage();
    toast(result.following ? 'Following this developer' : 'Unfollowed');
  },
  like: async (n, b) => {
    const result = await api('posts/' + n + '/like', 'POST', {});
    b.setAttribute('aria-pressed', result.liked);
    b.querySelector('span').textContent = result.likeCount;
  },
  save: async (n, b) => {
    const result = await api('posts/' + n + '/save', 'POST', {});
    b.setAttribute('aria-pressed', result.saved);
    if (!result.saved && tab === 'saved' && page === 'index') await loadPage();
    toast(result.saved ? 'Saved privately' : 'Bookmark removed');
  },
  comments: (n, b) => {
    const box = $('#thread-' + n);
    if (box.hidden) return discussion(n);
    box.hidden = true;
    b.setAttribute('aria-expanded', 'false');
  },
  deleteComment: async (n, b) => {
    await api('comments/' + n, 'DELETE');
    await discussion(b.dataset.post);
    toast('Comment deleted');
  },
  remove: (n) =>
    show(
      'Delete this post?',
      `<p>Its image and comments will be removed too.</p><button class="danger" data-act="confirm" data-id="${n}">Delete permanently</button>`,
    ),
  confirm: async (n) => {
    await api('posts/' + n, 'DELETE');
    modal.close();
    if (page === 'profile') await refreshProfile(true);
    else await loadPage();
    toast('Post deleted');
  },
});
forms.reply = async (data, f) => {
  const n = f.dataset.id;
  await api('posts/' + n + '/comments', 'POST', data);
  await discussion(n);
};
forms.post = async (data, f) => {
  const body = new FormData(f);
  if (!$('#image').files.length) body.delete('image');
  await api('posts', 'POST', body);
  clearFile();
  f.reset();
  $('#counter').textContent = '0 / 500';
  await loadPage();
  toast('Post published');
};
if (page === 'index')
  init(async () => {
    if (!me && ['following', 'saved'].includes(tab)) {
      location.replace('/login.html');
      return;
    }
    main.innerHTML = `${tab === 'explore' && !query ? composer() : ''}
 <div class="row tabs">${[
   ['explore', 'Explore'],
   ['following', 'Following'],
   ['saved', 'Saved'],
 ]
   .map(
     ([name, title]) =>
       `<a class="btn ${name === tab ? 'selected' : ''}" href="/?tab=${name}">${title}</a>`,
   )
   .join(
     '',
   )}<button type="button" data-act="find" aria-label="Find people" class="mobile-find square">${icon('users')}</button></div>
 ${query ? `<div class="row spread"><h2>Results for “${esc(query)}”</h2><a href="/" class="btn secondary">Clear</a></div>` : ''}${timeline()}`;
    if ($('#image')) {
      $('.composer textarea').oninput = (e) =>
        ($('#counter').textContent = e.target.value.length + ' / 500');
      $('#image').onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return clearFile();
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > 3 * 1024 * 1024
        ) {
          clearFile();
          toast('Choose a JPEG, PNG or WebP up to 3 MB.');
          return;
        }
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(file);
        $('#preview img').src = previewUrl;
        $('#preview').hidden = false;
      };
    }
    await Promise.all([sidebar(), loadPage()]);
  });
