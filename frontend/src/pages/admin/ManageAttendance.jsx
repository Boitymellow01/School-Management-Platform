import { useState } from "react";
import { useFetch } from "../../hooks";
import Card from "../../components/Card";

const names = (list) => list.join(", ") || "–";

function Report({ date }) {
  const { data, error } = useFetch(`/attendance/report?date=${date}`);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading...</p>;

  return data.map((c) => (
    <Card key={c.classId} title={c.className}>
      <p>Teacher: <strong>{c.teacher}</strong> | Students: <strong>{c.total}</strong></p>
      {!c.taken ? (
        <p className="muted">Register not submitted for this date.</p>
      ) : (
        <table>
          <thead><tr><th>Status</th><th>Number</th><th>Names</th></tr></thead>
          <tbody>
            <tr><td>Present</td><td>{c.present.length}</td><td>{names(c.present)}</td></tr>
            <tr><td>Late</td><td>{c.late.length}</td><td>{names(c.late)}</td></tr>
            <tr><td>Absent</td><td>{c.absent.length}</td><td>{names(c.absent)}</td></tr>
          </tbody>
        </table>
      )}
    </Card>
  ));
}

export default function ManageAttendance() {
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  return (
    <>
      <h2>Attendance report</h2>
      <label>Date <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {date && <Report key={date} date={date} />}
    </>
  );
}