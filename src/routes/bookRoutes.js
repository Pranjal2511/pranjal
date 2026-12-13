const express = require('express');
const controller = require('../controllers/bookController');
const router = express.Router();

router.post('/', controller.createBook);
router.get('/', controller.getBooks);

module.exports = router;
