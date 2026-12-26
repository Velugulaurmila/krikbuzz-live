const userTimestamps = new Map(); // userId -> number[]

export function chatRateLimit(req, res, next) {
  const userId = req.user?.id || req.ip;
  const now = Date.now();
  const windowMs = 10_000;
  const maxRequests = 5;

  const timestamps = (userTimestamps.get(userId) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    userTimestamps.set(userId, timestamps);
    return res.status(429).json({
      error: 'Rate limit exceeded: max 5 messages per 10 seconds',
    });
  }

  timestamps.push(now);
  userTimestamps.set(userId, timestamps);
  return next();
}
