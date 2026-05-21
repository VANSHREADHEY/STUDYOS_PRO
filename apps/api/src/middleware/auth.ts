import { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '../lib/jwt.js';
export function auth(req: Request, res: Response, next: NextFunction){
  const t = req.headers.authorization?.replace('Bearer ', '');
  if(!t) return res.status(401).json({error:'Unauthorized'});
  try { (req as any).user = verifyJwt(t); next(); } catch { res.status(401).json({error:'Invalid token'}); }
}
