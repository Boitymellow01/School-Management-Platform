const router = require("express").Router();
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");
const Assignment = require("../models/Assignment");
const Class = require("../models/Class");
const Student = require("../models/Student");
const auth = require("../middleware/auth");
const { wrap, myTeacher, myStudent } = require("../utils");

const populate = (q) => q.populate("class", "name").populate("createdBy", "name");

// ---------- File storage (Supabase Storage, private bucket) ----------
// The service key stays on the server only. Never put it in the frontend.
const BUCKET = process.env.SUPABASE_BUCKET || "submissions";
const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
    : null;
if (!supabase) console.warn("SUPABASE_URL / SUPABASE_SERVICE_KEY not set: document uploads are disabled");

const ALLOWED_EXT = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".png", ".jpg", ".jpeg"]);

const upload = multer({
  storage: multer.memoryStorage(), // file is held in memory, then sent to Supabase
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) =>
    ALLOWED_EXT.has(path.extname(file.originalname).toLowerCase())
      ? cb(null, true)
      : cb(new Error("File type not allowed (PDF, Word, PowerPoint, Excel, text or image only)")),
});

// Turns multer errors into normal JSON errors
const takeFile = (req, res, next) =>
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "File is too large (10 MB maximum)" : err.message;
    res.status(400).json({ message });
  });

// storedName in the database now holds the object key inside the bucket
const removeFiles = async (keys) => {
  const list = keys.filter(Boolean);
  if (!supabase || !list.length) return;
  try { await supabase.storage.from(BUCKET).remove(list); } catch (e) { console.error("File cleanup failed:", e.message); }
};

// Never expose the storage key to the browser
const publicSub = (s) => {
  if (!s) return s;
  const { file, ...rest } = s;
  return { ...rest, file: file ? { originalName: file.originalName, size: file.size } : null };
};

// Due dates are saved as midnight UTC. Work is late after the due day ends in South Africa (UTC+2).
const isLate = (dueDate) => Date.now() >= new Date(dueDate).getTime() + 22 * 60 * 60 * 1000;

// Never send other students' answers in a list
function forList(a, studentId) {
  const { submissions = [], ...rest } = a;
  if (!studentId) return { ...rest, submissionCount: submissions.length };
  const mine = submissions.find((s) => String(s.student) === String(studentId));
  return { ...rest, studentId, mine: publicSub(mine) || null };
}

async function ownsClass(userId, classId) {
  const t = await myTeacher(userId);
  return !!t && !!(await Class.exists({ _id: classId, teacher: t._id }));
}

// Admin: all. Teacher: their classes. Student: their class.
router.get("/", auth(), wrap(async (req, res) => {
  let filter = {};
  let studentId = null;
  if (req.user.role === "teacher") {
    const t = await myTeacher(req.user.id);
    const ids = t ? (await Class.find({ teacher: t._id }).select("_id")).map((c) => c._id) : [];
    filter = { class: { $in: ids } };
  } else if (req.user.role === "student") {
    const s = await myStudent(req.user.id);
    if (!s || !s.class) return res.json([]);
    filter = { class: s.class };
    studentId = s._id;
  }
  const list = await populate(Assignment.find(filter)).sort("dueDate").lean();
  res.json(list.map((a) => forList(a, studentId)));
}));

router.post("/", auth(["teacher"]), wrap(async (req, res) => {
  const { title, description, subject, class: cls, dueDate, totalMarks } = req.body || {};
  if (!title || !cls || !dueDate) return res.status(400).json({ message: "title, class and due date required" });
  if (Number.isNaN(new Date(dueDate).getTime())) return res.status(400).json({ message: "Invalid due date" });
  if (!(await ownsClass(req.user.id, cls))) return res.status(403).json({ message: "Not your class" });
  const a = await Assignment.create({ title, description, subject, class: cls, dueDate, totalMarks: Number(totalMarks) || 100, createdBy: req.user.id });
  res.status(201).json({ _id: a._id });
}));

// Student hands in (or changes) their answer and/or document, until it has been marked
router.post("/:id/submit", auth(["student"]), takeFile, wrap(async (req, res) => {
  const newFile = req.file;

  const text = String(req.body?.text || "").trim();
  if (text.length > 10000) return res.status(400).json({ message: "Answer is too long (10 000 characters maximum)" });

  const s = await myStudent(req.user.id);
  const a = await Assignment.findById(req.params.id);
  if (!s || !a || String(a.class) !== String(s.class)) return res.status(404).json({ message: "Assignment not found" });

  const old = a.submissions.find((x) => String(x.student) === String(s._id));
  if (old && old.grade !== null) return res.status(409).json({ message: "Already marked, so it can't be changed" });

  // Keep the existing file unless the student replaces or removes it
  const removeOld = req.body?.removeFile === "true";
  const keptFile = old && !removeOld && !newFile ? old.file : null;
  if (!text && !newFile && !keptFile) return res.status(400).json({ message: "Write an answer or attach a document" });
  if (newFile && !supabase) return res.status(503).json({ message: "Document uploads are not configured on the server" });

  // Upload the new document (nothing has been saved yet, so a failure here changes nothing)
  let file = keptFile;
  if (newFile) {
    const key = `${a._id}/${crypto.randomBytes(16).toString("hex")}${path.extname(newFile.originalname).toLowerCase()}`;
    const { error } = await supabase.storage.from(BUCKET).upload(key, newFile.buffer, {
      contentType: newFile.mimetype,
      upsert: false,
    });
    if (error) {
      console.error("Upload failed:", error.message);
      return res.status(502).json({ message: "Could not store the document. Please try again." });
    }
    file = { originalName: newFile.originalname, storedName: key, mimetype: newFile.mimetype, size: newFile.size };
  }

  const late = isLate(a.dueDate);
  const oldKey = old?.file?.storedName;
  try {
    if (old) Object.assign(old, { text, file, late, submittedAt: new Date() });
    else a.submissions.push({ student: s._id, text, file, late, submittedAt: new Date() });
    await a.save();
  } catch (err) {
    if (newFile) await removeFiles([file.storedName]); // don't leave an orphan upload
    throw err;
  }

  if (oldKey && oldKey !== file?.storedName) await removeFiles([oldKey]); // replaced or removed
  res.json({ late });
}));

// Teacher sees every student in the class and what they handed in
router.get("/:id/submissions", auth(["teacher"]), wrap(async (req, res) => {
  const a = await Assignment.findById(req.params.id).lean();
  if (!a) return res.status(404).json({ message: "Not found" });
  if (!(await ownsClass(req.user.id, a.class))) return res.status(403).json({ message: "Not your class" });
  const students = await Student.find({ class: a.class }).populate("user", "name").sort("studentNumber").lean();
  res.json(students.map((st) => ({
    student: st._id, name: st.user?.name, studentNumber: st.studentNumber,
    submission: publicSub((a.submissions || []).find((x) => String(x.student) === String(st._id))) || null,
  })));
}));

// Download a submitted document: the teacher who owns the class, or the student who submitted it
router.get("/:id/file/:studentId", auth(["teacher", "student"]), wrap(async (req, res) => {
  const a = await Assignment.findById(req.params.id).lean();
  if (!a) return res.status(404).json({ message: "Not found" });

  if (req.user.role === "teacher") {
    if (!(await ownsClass(req.user.id, a.class))) return res.status(403).json({ message: "Not your class" });
  } else {
    const s = await myStudent(req.user.id);
    if (!s || String(s._id) !== String(req.params.studentId)) return res.status(403).json({ message: "Not yours" });
  }

  const sub = (a.submissions || []).find((x) => String(x.student) === String(req.params.studentId));
  if (!sub?.file) return res.status(404).json({ message: "No file" });
  if (!supabase) return res.status(503).json({ message: "Document storage is not configured on the server" });

  const { data, error } = await supabase.storage.from(BUCKET).download(sub.file.storedName);
  if (error || !data) return res.status(404).json({ message: "File not found in storage" });
  res.attachment(sub.file.originalName); // sets Content-Disposition and content type
  res.send(Buffer.from(await data.arrayBuffer()));
}));

router.put("/:id/grade", auth(["teacher"]), wrap(async (req, res) => {
  const { student, grade, feedback } = req.body || {};
  const a = await Assignment.findById(req.params.id);
  if (!a) return res.status(404).json({ message: "Not found" });
  if (!(await ownsClass(req.user.id, a.class))) return res.status(403).json({ message: "Not your class" });
  const sub = a.submissions.find((x) => String(x.student) === String(student));
  if (!sub) return res.status(404).json({ message: "This student hasn't submitted" });
  const n = Number(grade);
  if (grade === "" || grade === null || grade === undefined || Number.isNaN(n) || n < 0 || n > a.totalMarks) {
    return res.status(400).json({ message: `Mark must be between 0 and ${a.totalMarks}` });
  }
  sub.grade = n;
  sub.feedback = String(feedback || "");
  await a.save();
  res.json({ message: "Saved" });
}));

router.delete("/:id", auth(["admin", "teacher"]), wrap(async (req, res) => {
  const a = await Assignment.findById(req.params.id);
  if (!a) return res.status(404).json({ message: "Not found" });
  if (req.user.role !== "admin" && String(a.createdBy) !== String(req.user.id)) return res.status(403).json({ message: "Not yours" });
  const keys = (a.submissions || []).map((s) => s.file?.storedName);
  await a.deleteOne();
  await removeFiles(keys); // clean up uploaded documents
  res.json({ message: "Deleted" });
}));

module.exports = router;