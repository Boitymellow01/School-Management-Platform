const mongoose = require("mongoose");

const submission = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    // Text is optional now: a student may hand in only a document
    text: { type: String, trim: true, maxlength: 10000, default: "" },
    file: {
      type: new mongoose.Schema(
        {
          originalName: String, // name the student sees
          storedName: String,   // random name on disk (never sent to the browser)
          mimetype: String,
          size: Number,
        },
        { _id: false }
      ),
      default: null,
    },
    submittedAt: { type: Date, required: true },
    late: { type: Boolean, default: false },
    grade: { type: Number, min: 0, default: null },
    feedback: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

module.exports = mongoose.model("Assignment", new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    subject: { type: String, trim: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: "Class", required: true },
    dueDate: { type: Date, required: true },
    totalMarks: { type: Number, default: 100, min: 1 },
    submissions: [submission],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
));