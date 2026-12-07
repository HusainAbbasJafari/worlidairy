import type { NextFunction, Request, Response } from 'express';
import { db } from '../db.js';
import type { Role } from '../generated/prisma/enums.js';
import { readToken } from './token.js';

/**
 * Only lets signed-in users through, optionally limited to certain roles.
 * The role comes from the database, never from the app. The user is put in res.locals.user.
 */
export function requireUser(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    const userId = token ? readToken(token) : null;
    const user = userId ? await db.user.findUnique({ where: { id: userId } }) : null;

    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    if (roles.length > 0 && !roles.includes(user.role)) {
      return res.status(403).json({ error: 'You do not have access to this.' });
    }
    res.locals.user = user;
    next();
  };
}
