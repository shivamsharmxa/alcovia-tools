import { Request, Response } from 'express';
import { resetStore } from '../data/store';

export function resetHandler(_req: Request, res: Response): void {
  resetStore();
  res.json({ ok: true });
}
