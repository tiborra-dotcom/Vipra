const router = require('express').Router();
const c = require('../controllers/scoreController');

router.post('/scores', c.submit);
router.get('/leaderboard', c.leaderboard);
router.get('/health', c.health);

module.exports = router;
