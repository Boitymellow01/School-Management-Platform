import { useAuth } from "../../context/AuthContext";
import { useFetch, fmtDate } from "../../hooks";
import Card, { Stat } from "../../components/Card";
import Announcements from "../../components/Announcements";

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data: att, error: attError } = useFetch("/attendance/me");
  const { data: exams, error: examError } = useFetch("/exams");
  const { data: assignments, error: assignmentError } = useFetch("/assignments");

  const s = att?.summary;
  const rate = s?.total ? `${Math.round(((s.present + s.late) / s.total) * 100)}%` : "–";

  const startOfToday = new Date(new Date().toDateString());
  const upcoming = exams
    ?.filter((e) => new Date(e.date) >= startOfToday)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
  const due = assignments
    ?.filter((a) => !a.mine && a.dueDate?.slice(0, 10) >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const error = attError || examError || assignmentError;

  return (
    <>
      <h2>Welcome, {user.name}</h2>
      {error && <p className="error">{error}</p>}
      <div className="stats">
        <Stat label="Attendance" value={rate} />
        <Stat label="Days absent" value={s?.absent} />
        <Stat label="Upcoming exams" value={upcoming?.length} />
        <Stat label="Assignments due" value={due?.length} />
      </div>

      <Card title="Assignments due">
        {due?.length ? (
          <ul>{due.map((a) => <li key={a._id}>{a.title}{a.subject ? ` (${a.subject})` : ""}: due {a.dueDate.slice(0, 10)}</li>)}</ul>
        ) : <p className="muted">Nothing due.</p>}
      </Card>

      <Card title="Upcoming exams">
        {upcoming?.length ? (
          <ul>{upcoming.map((e) => <li key={e._id}>{e.title} ({e.subject}): {fmtDate(e.date)}</li>)}</ul>
        ) : <p className="muted">None scheduled.</p>}
      </Card>

      <Announcements />
    </>
  );
}