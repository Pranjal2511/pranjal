const express = require('express');
const controller = require('../controllers/issueController');
const validateIssue = require('../middleware/validateIssue');
const validateObjectId = require('../middleware/validateObjectId');
const router = express.Router();

router.post('/', validateIssue, controller.createIssue);
router.get('/', controller.getIssues);
router.get('/stats', controller.getStats);
router.get('/:id', validateObjectId, controller.getIssueById);
router.patch('/:id/return', validateObjectId, controller.returnBook);

module.exports = router;
