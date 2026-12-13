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
