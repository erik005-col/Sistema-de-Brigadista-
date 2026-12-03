const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.post('/login', authController.login);
router.get('/perfil', requerirAutenticacion(), authController.obtenerPerfil);
router.put('/perfil', requerirAutenticacion(), authController.actualizarPerfil);
router.post('/logout', authController.logout);

module.exports = router;
