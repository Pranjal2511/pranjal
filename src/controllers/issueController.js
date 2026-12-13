const service = require('../services/issueService');

const createIssue = async (req, res, next) => {
    try {
        const result = await service.createIssue(req.body);
        res.status(201).json({
            success: true,
            message: 'Book issued',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getIssues = async (req, res, next) => {
    try {
        const result = await service.getIssues(req.query);
        res.status(200).json({
            success: true,
            message: 'Issues fetched',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getIssueById = async (req, res, next) => {
    try {
        const result = await service.getIssueById(req.params.id);
        res.status(200).json({
            success: true,
            message: 'Issue fetched',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const returnBook = async (req, res, next) => {
    try {
        const result = await service.returnBook(req.params.id);
        res.status(200).json({
            success: true,
            message: 'Book returned',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getStats = async (req, res, next) => {
    try {
        const result = await service.getStats();
        res.status(200).json({
            success: true,
            message: 'Stats fetched',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { createIssue, getIssues, getIssueById, returnBook, getStats };
