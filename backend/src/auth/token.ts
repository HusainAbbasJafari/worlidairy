import jwt from 'jsonwebtoken';

function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error('JWT_SECRET is not set');
  return value;
}

// 30 days, so a rider is not signed out in the middle of a route with no network.
export function createToken(userId: string): string {
  return jwt.sign({}, secret(), { subject: userId, expiresIn: '30d' });
}

/** The user id inside a valid token, or null. */
export function readToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });
    return typeof payload === 'object' ? (payload.sub ?? null) : null;
  } catch {
    return null;
  }
}
