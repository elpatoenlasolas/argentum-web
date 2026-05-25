import { Router, IRouter } from 'express';
import {
  login, logout, checkLogin, register,
  getCharacters, deleteCharacter, getRanking, saveCharacter, createCharacter,
} from './controllers';

const router: IRouter = Router();

// Auth
router.post('/login',           login);
router.post('/logout',          logout);
router.get('/checkuserlogged',  checkLogin);
router.post('/register',        register);

// Characters
router.get('/characters',                     getCharacters);
router.delete('/character/:id',               deleteCharacter);
router.post('/character',                     createCharacter);
router.post('/character/:idCharacter/save',   saveCharacter);

// Ranking
router.get('/ranking', getRanking);

export default router;
