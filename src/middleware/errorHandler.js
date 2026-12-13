const errorHandler = (error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    // Mongoose validation and invalid field/ID casts are client errors.
    if (error.name === 'ValidationError' || error.name === 'CastError') {
        return res.status(400).json({
            success: false,
            message: error.message,
            data: null
        });
    }

    // Keep expected business errors and malformed JSON as 4xx.
    const status = [400, 404, 409].includes(error.status) ? error.status : 500;
    res.status(status).json({
        success: false,
        message: status === 500 ? 'Internal Server Error' : error.message,
        data: null
    });
};

module.exports = errorHandler;
