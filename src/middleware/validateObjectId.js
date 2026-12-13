const mongoose = require('mongoose');

const validateObjectId = (req, res, next) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid ID',
            data: null
        });
    }
    next();
};

module.exports = validateObjectId;
