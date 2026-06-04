import { Router, IRouter } from 'express';
import {
  login, logout, checkLogin, register,
  getCharacters, deleteCharacter, getRanking, saveCharacter, createCharacter,
} from './controllers';
import { apiLimiter, authLimiter, createCharLimiter } from './middleware/rateLimiter';

const router: IRouter = Router();

// Apply general rate limiting to all API routes
router.use(apiLimiter);

// Auth (with strict rate limiting)
router.post('/login',           authLimiter, login);
router.post('/logout',          logout);
router.get('/checkuserlogged',  checkLogin);
router.post('/register',        authLimiter, register);

// Characters
router.get('/characters',                     getCharacters);
router.delete('/character/:id',               deleteCharacter);
router.post('/character',                     createCharLimiter, createCharacter);
router.post('/character/:idCharacter/save',   saveCharacter);

// Ranking
router.get('/ranking', getRanking);

export default router;
