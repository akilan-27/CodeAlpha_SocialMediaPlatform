import { Router } from 'express';
import { numberId, requireValue, textField } from '../middleware/errorHandler.js';
import { upload, saveImage, removeImage } from '../middleware/upload.js';

const topics = ['Projects', 'Data', 'Design', 'Backend', 'General'];
export function feed(
  db,
  viewer,
  { tab = 'explore', limit = 10, offset = 0, author = null, q = '' } = {},
) {
  requireValue(['explore', 'following', 'saved'].includes(tab), 'Unknown feed.');
  requireValue(tab === 'explore' || viewer, 'Log in to see that feed.', 401);
  limit = numberId(limit, 'limit');
  if (typeof offset === 'string' && /^\d+$/.test(offset)) offset = Number(offset);
  requireValue(
    limit <= 50 && Number.isSafeInteger(offset) && offset >= 0 && offset <= 1000000,
    'Invalid pagination.',
  );
  const search = textField(q, 'Search', 80, 0).toLowerCase();
  const posts = db
    .prepare(
      `SELECT p.id,p.content,p.topic,p.image_url AS imageUrl,p.created_at AS createdAt,
 u.id AS userId,u.username,u.display_name AS displayName,u.avatar_color AS avatarColor,
 (SELECT count(*) FROM likes WHERE post_id=p.id) AS likeCount,
 (SELECT count(*) FROM comments WHERE post_id=p.id) AS commentCount,
 EXISTS(SELECT 1 FROM likes WHERE post_id=p.id AND user_id=@viewer) AS likedByMe,
 EXISTS(SELECT 1 FROM bookmarks WHERE post_id=p.id AND user_id=@viewer) AS savedByMe
 FROM posts p JOIN users u ON u.id=p.user_id
 WHERE (@author IS NULL OR u.id=@author)
 AND (@tab!='following' OR EXISTS(SELECT 1 FROM follows WHERE follower_id=@viewer AND following_id=p.user_id))
 AND (@tab!='saved' OR EXISTS(SELECT 1 FROM bookmarks WHERE post_id=p.id AND user_id=@viewer))
 AND instr(lower(p.content||' '||p.topic||' '||u.username||' '||u.display_name),@search)>0
 ORDER BY p.id DESC LIMIT @count OFFSET @offset`,
    )
    .all({ viewer, author, tab, search, count: limit + 1, offset });
  return {
    posts: posts
      .slice(0, limit)
      .map((row) => ({ ...row, likedByMe: !!row.likedByMe, savedByMe: !!row.savedByMe })),
    hasMore: posts.length > limit,
    offset,
    limit,
  };
}
export function postsRoutes(db, auth) {
  const router = Router();
  router.get('/', (req, res) => {
    const { tab, limit, offset, q } = req.query;
    res.json(feed(db, req.user?.id || 0, { tab, limit, offset, q }));
  });
  router.post('/', auth.required, upload, async (req, res) => {
    const content = textField(req.body.content, 'Post', 500);
    const topic = req.body.topic ?? 'General';
    requireValue(topics.includes(topic), 'Invalid topic.');
    const imageUrl = await saveImage(req.file);
    let id;
    try {
      id = db
        .prepare('INSERT INTO posts(user_id,content,image_url,topic) VALUES(?,?,?,?)')
        .run(req.user.id, content, imageUrl, topic).lastInsertRowid;
    } catch (err) {
      await removeImage(imageUrl);
      throw err;
    }
    res.status(201).json({ id, content, imageUrl, topic });
  });
  router.param('id', (req, res, next, value) => {
    req.post = db.prepare('SELECT id,user_id,image_url FROM posts WHERE id=?').get(numberId(value));
    requireValue(req.post, 'Post not found.', 404);
    next();
  });
  router.delete('/:id', auth.required, async (req, res) => {
    requireValue(req.post.user_id === req.user.id, 'Only the author can remove this post.', 403);
    db.prepare('DELETE FROM posts WHERE id=? AND user_id=?').run(req.post.id, req.user.id);
    await removeImage(req.post.image_url);
    res.json({ ok: true });
  });
  // Table names are constants. All client-supplied values are bound parameters.
  for (const [path, table] of [
    ['like', 'likes'],
    ['save', 'bookmarks'],
  ]) {
    const remove = db.prepare(`DELETE FROM ${table} WHERE post_id=? AND user_id=?`);
    const insert = db.prepare(`INSERT INTO ${table}(post_id,user_id) VALUES(?,?)`);
    const toggle = db.transaction((post, user) => {
      const active = !remove.run(post, user).changes;
      if (active) insert.run(post, user);
      return active;
    });
    router.post('/:id/' + path, auth.required, (req, res) => {
      const active = toggle.immediate(req.post.id, req.user.id);
      if (path === 'save') return res.json({ saved: active });
      const likeCount = db
        .prepare('SELECT count(*) FROM likes WHERE post_id=?')
        .pluck()
        .get(req.post.id);
      res.json({ liked: active, likeCount });
    });
  }
  router.get('/:id/comments', (req, res) => {
    const comments = db
      .prepare(
        `SELECT c.id,c.user_id AS userId,c.created_at AS createdAt,c.content,
     u.username,u.display_name AS displayName,u.avatar_color AS avatarColor FROM comments c
     JOIN users u ON u.id=c.user_id WHERE post_id=? ORDER BY c.id`,
      )
      .all(req.post.id);
    res.json({ comments });
  });
  router.post('/:id/comments', auth.required, (req, res) => {
    const content = textField(req.body.content, 'Comment', 500);
    const result = db
      .prepare('INSERT INTO comments(post_id,user_id,content) VALUES(?,?,?)')
      .run(req.post.id, req.user.id, content);
    res.status(201).json({ id: result.lastInsertRowid, content });
  });
  return router;
}
