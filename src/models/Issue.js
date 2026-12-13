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
