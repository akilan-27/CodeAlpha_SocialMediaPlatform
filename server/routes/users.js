import { Router } from 'express';
import { feed } from './posts.js';
import { numberId, requireValue, textField } from '../middleware/errorHandler.js';
const fields = `SELECT u.id,u.username,u.display_name AS displayName,u.bio,u.avatar_color AS avatarColor,
 (SELECT count(*) FROM posts WHERE user_id=u.id) AS postCount,
 (SELECT count(*) FROM follows WHERE following_id=u.id) AS followerCount,
 (SELECT count(*) FROM follows WHERE follower_id=u.id) AS followingCount,
 EXISTS(SELECT 1 FROM follows WHERE follower_id=? AND following_id=u.id) AS isFollowing FROM users u `;
const publicUser = (row) => ({ ...row, isFollowing: !!row.isFollowing });
export function usersRoutes(db, auth) {
  const router = Router();
  const getUser = (viewer, id) => {
    const row = db.prepare(fields + 'WHERE u.id=?').get(viewer, id);
    requireValue(row, 'User not found.', 404);
    return publicUser(row);
  };
  router.get('/', (req, res) => {
    const q = textField(req.query.q ?? '', 'Search', 80, 0)
      .toLowerCase()
      .replace(/^@/, '');
    const rows = db
      .prepare(
        fields +
          `WHERE instr(lower(username||' '||display_name),?)>0
     ORDER BY isFollowing, followerCount DESC, id DESC LIMIT 50`,
      )
      .all(req.user?.id || 0, q);
    res.json({ users: rows.map(publicUser) });
  });
  router.patch('/me', auth.required, (req, res) => {
    const {
      displayName = req.user.displayName,
      bio = req.user.bio,
      avatarColor = req.user.avatarColor,
    } = req.body;
    requireValue(
      typeof avatarColor === 'string' && /^#[a-fA-F0-9]{6}$/.test(avatarColor),
      'Use a six-digit hex colour.',
    );
    db.prepare('UPDATE users SET display_name=?,bio=?,avatar_color=? WHERE id=?').run(
      textField(displayName, 'Display name', 48),
      textField(bio, 'Bio', 200, 0),
      avatarColor,
      req.user.id,
    );
    res.json({ user: getUser(req.user.id, req.user.id) });
  });
  const toggle = db.transaction((a, b) => {
    const removed = db
      .prepare('DELETE FROM follows WHERE follower_id=? AND following_id=?')
      .run(a, b).changes;
    if (!removed) db.prepare('INSERT INTO follows(follower_id,following_id) VALUES(?,?)').run(a, b);
    return !removed;
  });
  router.post('/:id/follow', auth.required, (req, res) => {
    const target = numberId(req.params.id),
      viewer = req.user.id;
    requireValue(target !== viewer, 'You cannot follow yourself.');
    getUser(viewer, target);
    const following = toggle.immediate(viewer, target);
    res.json({ following, followerCount: getUser(viewer, target).followerCount });
  });
  for (const [path, select, filter] of [
    ['followers', 'follower_id', 'following_id'],
    ['following', 'following_id', 'follower_id'],
  ]) {
    router.get('/:id/' + path, (req, res) => {
      const viewer = req.user?.id || 0,
        id = numberId(req.params.id);
      getUser(viewer, id);
      const rows = db
        .prepare(
          fields +
            `WHERE u.id IN (SELECT ${select} FROM follows WHERE ${filter}=?) ORDER BY username`,
        )
        .all(viewer, id);
      res.json({ users: rows.map(publicUser) });
    });
  }
  router.get('/:username', (req, res) => {
    const viewer = req.user?.id || 0;
    const row = db.prepare(fields + 'WHERE username=?').get(viewer, req.params.username);
    requireValue(row, 'Profile not found.', 404);
    const { limit, offset } = req.query;
    res.json({ user: publicUser(row), ...feed(db, viewer, { author: row.id, limit, offset }) });
  });
  return router;
}
