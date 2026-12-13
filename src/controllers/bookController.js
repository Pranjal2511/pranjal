const service = require('../services/issueService');

const createBook = async (req, res, next) => {
    try {
        const result = await service.createBook(req.body);
        res.status(201).json({
            success: true,
            message: 'Book created',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const getBooks = async (req, res, next) => {
    try {
        const result = await service.getBooks(req.query.category);
        res.status(200).json({
            success: true,
            message: 'Books fetched',
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { createBook, getBooks };
