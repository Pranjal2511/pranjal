const validateIssue = (req, res, next) => {
    const body = req.body || {};
    const required = ['book', 'memberId', 'memberName', 'dueDate'];
    const missing = required.filter((field) =>
        body[field] === undefined || body[field] === null ||
        (typeof body[field] === 'string' && body[field].trim() === '')
    );

    if (missing.length > 0) {
        return res.status(400).json({
            success: false,
            message: 'Missing required fields: ' + missing.join(', '),
            data: { missingFields: missing }
        });
    }
    next();
};

module.exports = validateIssue;
