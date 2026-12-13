FILE: q1/.env
PURPOSE: Environment configuration
------------------------------------------------------------------------------
PORT=8000
MONGO_URI=mongodb://127.0.0.1:27017/library




------------------------------------------------------------------------------
FILE: q1/src/config/db.js
PURPOSE: Connect to MongoDB
------------------------------------------------------------------------------
const mongoose = require('mongoose');

const connectDB = async () => {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB Connected');
};

module.exports = connectDB;


------------------------------------------------------------------------------
FILE: q1/src/app.js
PURPOSE: Express setup, routes and 404 handler
------------------------------------------------------------------------------
const express = require('express');
const bookRoutes = require('./routes/bookRoutes');
const issueRoutes = require('./routes/issueRoutes');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(logger);
app.use(express.json());

app.use('/api/books', bookRoutes);
app.use('/api/issues', issueRoutes);

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found',
        data: null
    });
});

app.use(errorHandler);

module.exports = app;


------------------------------------------------------------------------------
FILE: q1/src/server.js
PURPOSE: Connect first, then listen on port 8000
------------------------------------------------------------------------------
require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

const PORT = 8000;

const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
};

startServer();


==============================================================================
PART 2 - MODELS (8 marks)
==============================================================================

------------------------------------------------------------------------------
FILE: q1/src/models/Book.js
PURPOSE: Book schema
------------------------------------------------------------------------------
const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        minlength: 2
    },
    author: {
        type: String,
        required: true,
        trim: true
    },
    category: {
        type: String,
        required: true,
        enum: ['Fiction', 'Science', 'Technology', 'History', 'Biography']
    },
    totalCopies: {
        type: Number,
        required: true,
        min: 1
    },
    availableCopies: {
        type: Number,
        min: 0
    }
});

module.exports = mongoose.model('Book', bookSchema);


------------------------------------------------------------------------------
FILE: q1/src/models/Issue.js
PURPOSE: Issue schema and reference
------------------------------------------------------------------------------
const mongoose = require('mongoose');

const issueSchema = new mongoose.Schema({
    book: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book',
        required: true
    },
    memberId: {
        type: String,
        required: true,
        match: /^LIB\d{4}$/
    },
    memberName: {
        type: String,
        required: true,
        trim: true
    },
    dueDate: {
        type: Date,
        required: true
    },
    returnDate: {
        type: Date
    },
    status: {
        type: String,
        enum: ['issued', 'returned'],
        default: 'issued'
    },
    fine: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

module.exports = mongoose.model('Issue', issueSchema);


==============================================================================
PART 3 - SERVICES (layered CRUD, filtering, pagination and aggregation)
==============================================================================

------------------------------------------------------------------------------
FILE: q1/src/services/issueService.js
PURPOSE: All seven service functions; filtering and pagination in getIssues; aggregation in getStats
------------------------------------------------------------------------------
const Book = require('../models/Book');
const Issue = require('../models/Issue');

// 1. Create a book and initialize its available copies.
const createBook = async (data) => {
    const book = await Book.create({
        title: data.title,
        author: data.author,
        category: data.category,
        totalCopies: data.totalCopies,
        availableCopies: data.totalCopies
    });
    return book;
};

// 2. List books with an optional category filter.
const getBooks = async (category) => {
    const filter = {};
    if (category) {
        filter.category = category;
    }
    const books = await Book.find(filter);
    return books;
};

// 3. Issue a book: check existence, stock and duplicate issue.
const createIssue = async (data) => {
    const book = await Book.findById(data.book);

    if (!book) {
        const error = new Error('Book not found');
        error.status = 404;
        throw error;
    }

    if (book.availableCopies <= 0) {
        const error = new Error('No copies available');
        error.status = 409;
        throw error;
    }

    const existing = await Issue.findOne({
        book: data.book,
        memberId: data.memberId,
        status: 'issued'
    });

    if (existing) {
        const error = new Error('Member already holds this book');
        error.status = 409;
        throw error;
    }

    const issue = await Issue.create({
        book: data.book,
        memberId: data.memberId,
        memberName: data.memberName,
        dueDate: data.dueDate
    });

    book.availableCopies -= 1;
    await book.save();
    return issue;
};

// 4. Filter, sort and paginate issues.
const getIssues = async (query = {}) => {
    const filter = {};

    if (query.status) {
        filter.status = query.status;
    }
    if (query.memberId) {
        filter.memberId = query.memberId;
    }
    if (query.overdue === 'true') {
        filter.status = 'issued';
        filter.dueDate = { $lt: new Date() };
    }

    const requestedPage = Number(query.page);
    const requestedLimit = Number(query.limit);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? requestedLimit : 5;
    const skip = (page - 1) * limit;

    const items = await Issue.find(filter)
        .sort({ dueDate: 1, _id: 1 })
        .skip(skip)
        .limit(limit);

    const total = await Issue.countDocuments(filter);
    const totalPages = Math.ceil(total / limit);

    return { items, page, limit, total, totalPages };
};

// 5. Find one issue and populate the referenced book.
const getIssueById = async (id) => {
    const issue = await Issue.findById(id)
        .populate('book', 'title author');

    if (!issue) {
        const error = new Error('Issue not found');
        error.status = 404;
        throw error;
    }
    return issue;
};

// 6. Return a book: Rs 10 per full late day.
const returnBook = async (id) => {
    const issue = await Issue.findById(id);

    if (!issue) {
        const error = new Error('Issue not found');
        error.status = 404;
        throw error;
    }
    if (issue.status === 'returned') {
        const error = new Error('Book already returned');
        error.status = 400;
        throw error;
    }

    const book = await Book.findById(issue.book);
    if (!book) {
        const error = new Error('Book not found');
        error.status = 404;
        throw error;
    }

    issue.returnDate = new Date();
    issue.status = 'returned';
    const millisecondsPerDay = 24 * 60 * 60 * 1000;
    const lateDays = Math.max(0, Math.floor((issue.returnDate - issue.dueDate) / millisecondsPerDay));
    issue.fine = lateDays * 10;
    book.availableCopies += 1;

    await issue.save();
    await book.save();
    return issue;
};

// 7. One aggregation pipeline for category-wise statistics.
const getStats = async () => {
    const stats = await Issue.aggregate([
        {
            $lookup: {
                from: 'books',
                localField: 'book',
                foreignField: '_id',
                as: 'bookDetails'
            }
        },
        { $unwind: '$bookDetails' },
        {
            $group: {
                _id: '$bookDetails.category',
                totalIssues: { $sum: 1 },
                stillIssued: {
                    $sum: { $cond: [{ $eq: ['$status', 'issued'] }, 1, 0] }
                },
                totalFine: {
                    $sum: { $cond: [{ $eq: ['$status', 'returned'] }, '$fine', 0] }
                }
            }
        },
        { $sort: { totalIssues: -1 } }
    ]);
    return stats;
};

module.exports = {
    createBook,
    getBooks,
    createIssue,
    getIssues,
    getIssueById,
    returnBook,
    getStats
};


==============================================================================
PART 4 - CONTROLLERS (layered CRUD)
==============================================================================

------------------------------------------------------------------------------
FILE: q1/src/controllers/bookController.js
PURPOSE: Create and list books
------------------------------------------------------------------------------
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


------------------------------------------------------------------------------
FILE: q1/src/controllers/issueController.js
PURPOSE: Create, list, fetch, return and stats
------------------------------------------------------------------------------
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


==============================================================================
PART 5 - ROUTES (layered CRUD)
==============================================================================

------------------------------------------------------------------------------
FILE: q1/src/routes/bookRoutes.js
PURPOSE: Book endpoints
------------------------------------------------------------------------------
const express = require('express');
const controller = require('../controllers/bookController');
const router = express.Router();

router.post('/', controller.createBook);
router.get('/', controller.getBooks);

module.exports = router;


------------------------------------------------------------------------------
FILE: q1/src/routes/issueRoutes.js
PURPOSE: Issue endpoints with validation; stats before :id
------------------------------------------------------------------------------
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


==============================================================================
PART 6 - MIDDLEWARE (8 marks)
==============================================================================

------------------------------------------------------------------------------
FILE: q1/src/middleware/logger.js
PURPOSE: Method, URL and elapsed time
------------------------------------------------------------------------------
const logger = (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(req.method, req.originalUrl, duration + 'ms');
    });
    next();
};

module.exports = logger;


------------------------------------------------------------------------------
FILE: q1/src/middleware/validateIssue.js
PURPOSE: Check POST body and list missing fields
------------------------------------------------------------------------------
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


------------------------------------------------------------------------------
FILE: q1/src/middleware/validateObjectId.js
PURPOSE: Validate route ID
------------------------------------------------------------------------------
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


------------------------------------------------------------------------------
FILE: q1/src/middleware/errorHandler.js
PURPOSE: Central error handler
------------------------------------------------------------------------------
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

module.exports = errorHandler;"# pranjal" 
