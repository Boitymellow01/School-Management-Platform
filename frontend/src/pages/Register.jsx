import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { GRADES } from "../grades";

const blank = { name: "", email: "", password: "", confirm: "", studentNumber: "", grade: "" };

// Password field with Show/Hide inside the box
function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      {/* Hides the eye icon that Microsoft Edge adds on its own */}
      <style>{`input::-ms-reveal { display: none; }`}</style>
      <input
        {...props}
        type={show ? "text" : "password"}
        style={{ width: "100%", boxSizing: "border-box", margin: 0, paddingRight: 70 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        style={{
          position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
          background: "none", border: "none", padding: 0, cursor: "pointer",
          color: "#e2a53f", font: "inherit", fontSize: 14, fontWeight: 600,
        }}
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  if (user) return <Navigate to={`/${user.role}/`} replace />;

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) return setError("Passwords do not match");
    setBusy(true);
    try {
      const { confirm, ...body } = form;
      const u = await register({ ...body, role: "student" });
      nav(`/${u.role}/`);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <Link to="/" className="muted">&larr; Back to home</Link>
        <h2>Create a student account</h2>
        <p className="muted">Teachers get their account from the school administrator.</p>
        <label>Full name<input value={form.name} onChange={set("name")} required autoFocus /></label>
        <label>Email<input type="email" value={form.email} onChange={set("email")} required /></label>
        <label>Student number<input value={form.studentNumber} onChange={set("studentNumber")} required /></label>
        <label>Grade
          <select value={form.grade} onChange={set("grade")} required>
            <option value="">— choose your grade —</option>
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label>Password (6+ characters)<PasswordInput value={form.password} onChange={set("password")} required minLength={6} autoComplete="new-password" /></label>
        <label>Confirm password<PasswordInput value={form.confirm} onChange={set("confirm")} required autoComplete="new-password" /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Creating…" : "Register"}</button>
        <p className="muted">Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}