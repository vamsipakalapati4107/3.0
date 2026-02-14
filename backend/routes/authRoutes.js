const express = require('express');
const { login, forgotPin, resetPin } = require('../controllers/authController');

const router = express.Router();
router.post('/login', login);
router.post('/forgot-pin', forgotPin);
router.post('/reset-pin', resetPin);

module.exports = router;
