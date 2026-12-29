export function requireValue(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status, expose: true });
}
export function numberId(value, label = 'ID') {
  const n = Number(value);
  requireValue(
    ['string', 'number'].includes(typeof value) && Number.isSafeInteger(n) && n > 0,
    'Invalid ' + label + '.',
  );
  return n;
}
export function textField(value, label, max, min = 1) {
  const text = typeof value === 'string' ? value.trim() : '';
  requireValue(
    text.length >= min && text.length <= max,
    `${label} must have ${min} to ${max} characters.`,
  );
  return text;
}
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.status || 500;
  if (status >= 500) console.error(error.code || error.name);
  res.status(status).json({
    error:
      error.expose && error.type !== 'entity.parse.failed'
        ? error.message
        : status >= 500
          ? 'Please retry in a moment.'
          : 'Invalid request.',
  });
}
