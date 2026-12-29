import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { requireValue } from './errorHandler.js';

export function authentication(db, secret, production) {
  const cookie = 'orbit_session';
  const options = { httpOnly: true, secure: production, sameSite: 'lax', path: '/' };
  const issuer = 'orbit',
    ttl = 7 * 24 * 3600;
  const now = () => Math.floor(Date.now() / 1000);
  const lookup =
    db.prepare(`SELECT u.id,u.display_name AS displayName,u.username,u.email,u.bio,u.avatar_color AS avatarColor FROM users u JOIN sessions s ON s.user_id=u.id
   WHERE s.jti=? AND s.user_id=? AND s.expires_at>?`);
  function issue(res, user) {
    const jti = randomUUID();
    const token = jwt.sign({ sub: String(user.id) }, secret, {
      issuer,
      jwtid: jti,
      expiresIn: ttl,
      algorithm: 'HS256',
    });
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now());
    db.prepare('INSERT INTO sessions(jti,user_id,expires_at) VALUES (?,?,?)').run(
      jti,
      user.id,
      now() + ttl,
    );
    res.cookie(cookie, token, { ...options, maxAge: ttl * 1000 });
  }
  function optional(req, res, next) {
    let claims;
    try {
      claims = jwt.verify(req.cookies[cookie], secret, { algorithms: ['HS256'], issuer });
    } catch {
      return next();
    }
    req.user = lookup.get(claims.jti, claims.sub, now());

    req.jti = claims.jti;
    next();
  }
  function required(req, res, next) {
    requireValue(req.user, 'Please log in to continue.', 401);
    next();
  }
  function logout(req, res) {
    db.prepare('DELETE FROM sessions WHERE jti=?').run(req.jti);
    res.clearCookie(cookie, options).json({ ok: true });
  }
  return { issue, optional, required, logout };
}
