import { Router } from 'express';
import { numberId, requireValue } from '../middleware/errorHandler.js';
export function commentsRoutes(db) {
  const router = Router();
  router.delete('/:id', (req, res) => {
    const id = numberId(req.params.id);
    const comment = db.prepare('SELECT user_id FROM comments WHERE id=?').get(id);
    requireValue(comment, 'Comment not found.', 404);
    requireValue(comment.user_id === req.user.id, 'Only the author can delete this comment.', 403);
    db.prepare('DELETE FROM comments WHERE id=? AND user_id=?').run(id, req.user.id);
    res.json({ ok: true });
  });
  return router;
}
