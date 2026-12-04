import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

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

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={`/${user.role}/`} replace />;

  async function submit(e) {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const u = await login(email, password);
      nav(`/${u.role}/`);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <Link to="/" className="muted">&larr; Back to home</Link>
        <h2>School Management Platform</h2>
        <p className="muted">Sign in to continue</p>
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
        <label>Password<PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="muted">New student? <Link to="/register">Create an account</Link></p>
      </form>
    </div>
  );
}