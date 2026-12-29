import { test, before, after } from 'node:test';
import { once } from 'node:events';
import { numberId, textField } from '../server/middleware/errorHandler.js';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';
import { createApp } from '../server/app.js';
import { openDatabase, root } from '../server/db/database.js';
import { seed, demoPassword } from '../server/db/seed.js';

const dir = mkdtempSync(join(tmpdir(), 'orbit-'));
const file = join(dir, 'test.sqlite');
let db, server, base;
before(async () => {
  process.env.NODE_ENV = 'test';
  db = openDatabase(file);
  seed(db);
  server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server) {
    server.close();
    await once(server, 'close');
  }
  db?.close();
  rmSync(dir, { recursive: true, force: true });
});
function client() {
  let cookie = '';
  async function request(path, method = 'GET', body, status = 200) {
    const multipart = body instanceof FormData;
    const headers = { Cookie: cookie };
    if (!multipart) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + '/api/' + path, {
      method,
      headers,
      body: multipart ? body : JSON.stringify(body),
    });
    const data = await res.json();
    assert.equal(res.status, status, `${method} ${path} ${JSON.stringify(data)}`);
    const set = res.headers.get('set-cookie');
    if (set) {
      assert.match(set, /HttpOnly/i);
      assert.match(set, /SameSite=Lax/i);
      cookie = set.split(';')[0];
    }
    return data;
  }
  request.cookie = () => cookie;
  request.login = async (identifier) =>
    (await request('auth/login', 'POST', { identifier, password: demoPassword })).user;
  return request;
}
test('SQLite schema, repeatable seed and password hashes', () => {
  assert.ok(existsSync(file));
  assert.deepEqual(seed(db), { users: 5, posts: 12, comments: 16, likes: 24, follows: 9 });
  const hash = db.prepare("SELECT password_hash FROM users WHERE username='maya'").pluck().get();
  assert.ok(bcrypt.getRounds(hash) >= 10 && bcrypt.compareSync(demoPassword, hash));
});
test('all HTML pages, scripts, stylesheet, icons and font return HTTP 200', async () => {
  const paths = new Set(['/', '/icons.svg', '/sans.woff2']);
  for (const name of ['index', 'login', 'register', 'profile']) {
    const res = await fetch(base + '/' + name + '.html');
    assert.equal(res.status, 200);
    assert.ok(res.headers.has('content-security-policy'));
    const html = await res.text();
    assert.match(html, /<main/);
    for (const [, path] of html.matchAll(/(?:src|href)="(\/[^"#]+)"/g)) paths.add(path);
  }
  for (const path of paths) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    assert.ok((await res.arrayBuffer()).byteLength > 0);
  }
  assert.equal((await fetch(base + '/.env')).status, 404);
});
test('signup, unique handles and email, signout, revoked JWT, email and username login', async () => {
  const c = client();
  const account = {
    username: 'Reader',
    email: 'r@example.com',
    displayName: 'R',
    password: demoPassword,
  };
  await c('auth/register', 'POST', { ...account, username: '!' }, 400);
  await c('auth/register', 'POST', { ...account, password: 'short' }, 400);
  const { user } = await c('auth/register', 'POST', account, 201);
  assert.equal(user.username, 'reader');
  assert.ok(!('password_hash' in user));
  await c('auth/register', 'POST', { ...account, username: 'other' }, 409);
  await c('auth/register', 'POST', { ...account, email: 'new@example.com' }, 409);
  assert.equal((await c('auth/me')).user.id, user.id);
  const old = c.cookie();
  assert.equal(old.split('.').length, 3);
  await c('auth/logout', 'POST', {});
  assert.equal((await fetch(base + '/api/auth/me', { headers: { Cookie: old } })).status, 401);
  await c('auth/login', 'POST', { identifier: 'reader', password: 'wrong-entry' }, 401);
  assert.equal((await c.login(account.email)).id, user.id);
  assert.equal((await c.login(account.username)).id, user.id);
});
test('guest restrictions and origin checks', async () => {
  const guest = client();
  for (const [path, method] of [
    ['auth/me', 'GET'],
    ['auth/logout', 'POST'],
    ['users/me', 'PATCH'],
    ['users/1/follow', 'POST'],
    ['posts', 'POST'],
    ['posts/1', 'DELETE'],
    ['posts/1/like', 'POST'],
    ['posts/1/comments', 'POST'],
    ['comments/1', 'DELETE'],
    ['posts?tab=following', 'GET'],
    ['posts?tab=saved', 'GET'],
  ]) {
    await guest(path, method, method === 'GET' ? undefined : {}, 401);
  }
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 403);
});
test('edit profile, discover by display name, keep login data private', async () => {
  const a = client(),
    guest = client();
  await a.login('zoe');
  await a('users/me', 'PATCH', { avatarColor: 'invalid' }, 400);
  const change = { displayName: 'Zoe Chen', bio: 'A new bio', avatarColor: '#135ace' };
  await a('users/me', 'PATCH', change);
  const { user, posts } = await guest('users/zoe');
  assert.equal(user.avatarColor, change.avatarColor);
  assert.equal(user.bio, change.bio);
  assert.ok(posts.every((p) => p.username === 'zoe'));
  assert.equal(user.postCount, posts.length);
  const result = (await guest('users?q=chen')).users;
  assert.equal(result.length, 1);
  assert.ok(!('email' in result[0]) && !('password_hash' in user));
  await guest('users/unknown', 'GET', undefined, 404);
});
test('create, like, unlike, comment, bookmark, block unauthorized deletion and cascade', async () => {
  const a = client(),
    b = client();
  await a.login('maya');
  await b.login('arun');
  for (const content of ['  ', 'x'.repeat(501)]) await a('posts', 'POST', { content }, 400);
  const { id } = await a('posts', 'POST', { content: 'Demo post', topic: 'Backend' }, 201);
  const path = 'posts/' + id;
  assert.deepEqual(await b(path + '/like', 'POST', {}), { liked: true, likeCount: 1 });
  assert.equal((await b('posts')).posts[0].likedByMe, true);
  assert.deepEqual(await b(path + '/like', 'POST', {}), { liked: false, likeCount: 0 });
  const comment = await b(path + '/comments', 'POST', { content: 'Great!' }, 201);
  assert.equal((await a(path + '/comments')).comments[0].username, 'arun');
  assert.equal((await a('posts')).posts[0].commentCount, 1);
  await a('comments/' + comment.id, 'DELETE', undefined, 403);
  await b('comments/' + comment.id, 'DELETE');
  assert.equal((await a(path + '/comments')).comments.length, 0);
  await b(path + '/comments', 'POST', { content: 'Second reply' }, 201);
  await b(path + '/save', 'POST', {});
  assert.equal((await b('posts?tab=saved')).posts.length, 1);
  assert.equal((await a('posts?tab=saved')).posts.length, 0);
  await b(path, 'DELETE', undefined, 403);
  await a(path, 'DELETE');
  await b(path + '/comments', 'GET', undefined, 404);
  assert.equal((await b('posts?tab=saved')).posts.length, 0);
  assert.equal(db.prepare('SELECT count(*) FROM comments WHERE post_id=?').pluck().get(id), 0);
});
test('follow lists, no self-follow, filtered feed, unfollow and persistent seed changes', async () => {
  const a = client(),
    b = client();
  const viewer = await a.login('dev');
  const author = await b.login('nila');
  await a('users/' + viewer.id + '/follow', 'POST', {}, 400);
  const path = 'users/' + author.id;
  const count = (await a('users/nila')).user.followerCount;
  assert.deepEqual(await a(path + '/follow', 'POST', {}), {
    following: true,
    followerCount: count + 1,
  });
  assert.ok((await a(path + '/followers')).users.some((u) => u.id === viewer.id));
  assert.ok((await a('users/' + viewer.id + '/following')).users.some((u) => u.id === author.id));
  assert.equal((await a('users?q=nila')).users[0].isFollowing, true);
  const { id } = await b('posts', 'POST', { content: 'New map!' }, 201);
  assert.equal((await a('posts?tab=following')).posts[0].id, id);
  assert.equal((await a(path + '/follow', 'POST', {})).following, false);
  seed(db);
  assert.ok(!(await a('posts?tab=following')).posts.some((p) => p.id === id));
  await b('posts/' + id, 'DELETE');
});
test('explore pagination, search and limits', async () => {
  const c = client();
  const a = await c('posts?tab=explore&limit=6&offset=0');
  const b = await c('posts?limit=6&offset=6');
  assert.equal(new Set([...a.posts, ...b.posts].map((p) => p.id)).size, 12);
  assert.equal(a.hasMore, true);
  assert.equal(b.hasMore, false);
  assert.ok((await c('posts?q=keyboard')).posts.length > 0);
  await c('posts?limit=51', 'GET', undefined, 400);
  await c('posts?offset=1e1', 'GET', undefined, 400);
  await c('posts?q=a&q=b', 'GET', undefined, 400);
  await c('posts?offset=-1', 'GET', undefined, 400);
});
test('multipart upload, WebP conversion, public image and cleanup on post deletion', async () => {
  const c = client();
  await c.login('maya');
  const png = await sharp({ create: { width: 48, height: 32, channels: 3, background: '#5868dc' } })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set('content', 'A blue square');
  form.set('image', new Blob([png], { type: 'image/png' }), 'test.png');
  const post = await c('posts', 'POST', form, 201);
  try {
    assert.match(post.imageUrl, /^\/uploads\/[a-f0-9-]+\.webp$/);
    const res = await fetch(base + post.imageUrl);
    assert.equal(res.status, 200);
    assert.equal((await sharp(Buffer.from(await res.arrayBuffer())).metadata()).format, 'webp');
  } finally {
    await c('posts/' + post.id, 'DELETE');
  }
  assert.equal(existsSync(join(root, 'public', post.imageUrl)), false);
  assert.equal((await fetch(base + post.imageUrl)).status, 404);
});
test('invalid attachments and 3 MB limit', async () => {
  const c = client();
  await c.login('arun');
  for (const [type, data, status] of [
    ['text/plain', 'not an image', 415],
    ['image/png', 'not a PNG', 415],
    ['image/jpeg', Buffer.alloc(3145729), 413],
  ]) {
    const form = new FormData();
    form.set('content', 'Invalid upload');
    form.set('image', new Blob([data], { type }), 'bad.jpg');
    await c('posts', 'POST', form, status);
  }
  assert.deepEqual(db.pragma('foreign_key_check'), []);
});

test('reject ambiguous IDs and malformed optional text without losing omitted defaults', () => {
  for (const value of ['1e1', '0x10', '1.0', [1], true, {}, 0, -1]) {
    assert.throws(() => numberId(value), { status: 400 });
  }
  assert.equal(numberId('12'), 12);
  assert.equal(textField(undefined, 'Note', 80, 0), '');
  assert.equal(textField('  ok  ', 'Note', 80, 0), 'ok');
  for (const value of [[], {}, false, 0, null]) {
    assert.throws(() => textField(value, 'Note', 80, 0), { status: 400 });
  }
});
