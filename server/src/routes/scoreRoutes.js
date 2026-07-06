import { Router } from 'express';
import { postScore, getLeaderboard, getHealth } from '../controllers/scoreController.js';

export function scoreRoutes() {
  const router = Router();
  router.post('/scores', postScore);
  router.get('/leaderboard', getLeaderboard);
  router.get('/health', getHealth);
  return router;
}
