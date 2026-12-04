import { useState } from "react";
import { api } from "../api";
import { useFetch, fmtDate } from "../hooks";
import { useAuth } from "../context/AuthContext";
import Card from "./Card";

const blank = { title: "", subject: "", class: "", dueDate: "", totalMarks: 100, description: "" };
const ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg";

// Teachers (canPost) create and mark. Students read and submit.
export default function Assignments({ canPost }) {
  const { user } = useAuth();
  const { data, error, reload } = useFetch("/assignments");
  const { data: classes } = useFetch(canPost ? "/classes" : null);
  const [form, setForm] = useState(blank);
  const [openId, setOpenId] = useState(null);
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function post(e) {
    e.preventDefault(); setMsg("");
    try { await api.post("/assignments", form); setForm(blank); reload(); }
    catch (err) { setMsg(err.message); }
  }
  async function remove(id) {
    if (!confirm("Delete this assignment and all submissions?")) return;
    try { await api.del(`/assignments/${id}`); reload(); } catch (err) { setMsg(err.message); }
  }

  return (
    <>
      <h2>Assignments</h2>
      {canPost && (
        <Card title="New assignment">
          <form className="form grid" onSubmit={post}>
            <label>Title<input value={form.title} onChange={set("title")} required /></label>
            <label>Subject<input value={form.subject} onChange={set("subject")} /></label>
            <label>Class
              <select value={form.class} onChange={set("class")} required>
                <option value="">— choose —</option>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            <label>Due date<input type="date" value={form.dueDate} onChange={set("dueDate")} required /></label>
            <label>Total marks<input type="number" min="1" value={form.totalMarks} onChange={set("totalMarks")} required /></label>
            <label style={{ gridColumn: "1 / -1" }}>Instructions
              <textarea rows={3} value={form.description} onChange={set("description")} />
            </label>
            <div className="row"><button className="btn">Post assignment</button></div>
          </form>
        </Card>
      )}
      {(error || msg) && <p className="error">{error || msg}</p>}
      {data?.length === 0 && <p className="muted">No assignments yet.</p>}
      {data?.map((a) => (
        <Card key={a._id} title={a.title} action={
          canPost && a.createdBy?._id === user.id && <button className="btn danger sm" onClick={() => remove(a._id)}>Delete</button>
        }>
          {a.description && <p style={{ whiteSpace: "pre-wrap" }}>{a.description}</p>}
          <p className="muted">
            {a.subject ? `${a.subject} · ` : ""}{a.class?.name} · by {a.createdBy?.name} · due {fmtDate(a.dueDate)} · out of {a.totalMarks ?? 100}
          </p>
          {canPost ? (
            <>
              <button className="btn secondary sm" onClick={() => setOpenId(openId === a._id ? null : a._id)}>
                {openId === a._id ? "Hide submissions" : `View submissions (${a.submissionCount})`}
              </button>
              {openId === a._id && <Submissions assignment={a} onSaved={reload} />}
            </>
          ) : (
            <StudentAnswer assignment={a} onSaved={reload} />
          )}
        </Card>
      ))}
    </>
  );
}

// Button that downloads a submitted document (sends the login token, so a plain link won't work)
function FileLink({ assignmentId, studentId, file }) {
  const [err, setErr] = useState("");
  if (!file) return null;
  return (
    <div>
      <button
        type="button"
        className="btn secondary sm"
        onClick={() => api.download(`/assignments/${assignmentId}/file/${studentId}`, file.originalName).catch((e) => setErr(e.message))}
      >
        📎 {file.originalName}
      </button>
      {err && <span className="error"> {err}</span>}
    </div>
  );
}

function StudentAnswer({ assignment, onSaved }) {
  const mine = assignment.mine;
  const studentId = assignment.studentId;
  const [text, setText] = useState(mine?.text || "");
  const [file, setFile] = useState(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [fileKey, setFileKey] = useState(0); // used to reset the file input after sending
  const [msg, setMsg] = useState({ text: "", ok: true });
  const [busy, setBusy] = useState(false);
  const marked = mine && mine.grade !== null;

  const keepsOldFile = !!mine?.file && !removeFile;
  const canSend = text.trim() || file || keepsOldFile;

  async function submit(e) {
    e.preventDefault(); setMsg({ text: "", ok: true }); setBusy(true);
    try {
      const fd = new FormData();
      fd.append("text", text);
      if (file) fd.append("file", file);
      if (removeFile) fd.append("removeFile", "true");
      const r = await api.upload(`/assignments/${assignment._id}/submit`, fd);
      setMsg({ text: r.late ? "Submitted (late)" : "Submitted", ok: true });
      setFile(null); setRemoveFile(false); setFileKey((k) => k + 1);
      onSaved();
    } catch (err) { setMsg({ text: err.message, ok: false }); }
    finally { setBusy(false); }
  }

  if (marked) {
    return (
      <>
        <p><span className="pill present">marked</span> <strong>{mine.grade} / {assignment.totalMarks ?? 100}</strong></p>
        {mine.feedback && <p>Teacher feedback: {mine.feedback}</p>}
        {mine.text && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>Your answer: {mine.text}</p>}
        <FileLink assignmentId={assignment._id} studentId={studentId} file={mine.file} />
      </>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      {mine && <p><span className={`pill ${mine.late ? "late" : "present"}`}>{mine.late ? "submitted late" : "submitted"}</span> You can change it until it is marked.</p>}
      <textarea
        rows={5}
        maxLength={10000}
        placeholder="Write your answer (optional if you attach a document)…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {keepsOldFile && !file && (
        <div>
          <FileLink assignmentId={assignment._id} studentId={studentId} file={mine.file} />
          <button type="button" className="btn danger sm" onClick={() => setRemoveFile(true)}>Remove file</button>
        </div>
      )}
      {removeFile && !file && <p className="muted">File will be removed when you resubmit.</p>}
      <label>{mine?.file ? "Replace document" : "Attach a document"} (max 10 MB)
        <input key={fileKey} type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
      </label>
      <button className="btn" disabled={busy || !canSend}>{busy ? "Sending…" : mine ? "Resubmit" : "Submit"}</button>
      {msg.text && <p className={msg.ok ? "ok" : "error"}>{msg.text}</p>}
    </form>
  );
}

function Submissions({ assignment, onSaved }) {
  const { data, error, reload } = useFetch(`/assignments/${assignment._id}/submissions`);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.length) return <p className="muted">No students in this class.</p>;
  return (
    <table>
      <thead><tr><th>Student</th><th>Answer</th><th>Mark and feedback</th></tr></thead>
      <tbody>
        {data.map((r) => (
          <tr key={r.student}>
            <td>{r.name}<div className="muted">{r.studentNumber}</div></td>
            {r.submission ? (
              <>
                <td style={{ whiteSpace: "pre-wrap", maxWidth: 320 }}>
                  {r.submission.text}
                  <FileLink assignmentId={assignment._id} studentId={r.student} file={r.submission.file} />
                  <div className="muted">{fmtDate(r.submission.submittedAt)} {r.submission.late && <span className="pill late">late</span>}</div>
                </td>
                <td><MarkForm assignment={assignment} row={r} onSaved={() => { reload(); onSaved(); }} /></td>
              </>
            ) : <td colSpan={2} className="muted">Not submitted</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MarkForm({ assignment, row, onSaved }) {
  const [grade, setGrade] = useState(row.submission.grade ?? "");
  const [feedback, setFeedback] = useState(row.submission.feedback || "");
  const [msg, setMsg] = useState({ text: "", ok: true });

  async function save(e) {
    e.preventDefault(); setMsg({ text: "", ok: true });
    try {
      await api.put(`/assignments/${assignment._id}/grade`, { student: row.student, grade, feedback });
      setMsg({ text: "Saved", ok: true });
      onSaved();
    } catch (err) { setMsg({ text: err.message, ok: false }); }
  }

  return (
    <form className="form" onSubmit={save}>
      <input type="number" min="0" max={assignment.totalMarks ?? 100} step="any" placeholder={`Mark out of ${assignment.totalMarks ?? 100}`} value={grade} onChange={(e) => setGrade(e.target.value)} required />
      <input placeholder="Feedback (optional)" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      <button className="btn sm">Save mark</button>
      {msg.text && <span className={msg.ok ? "ok" : "error"}>{msg.text}</span>}
    </form>
  );
}