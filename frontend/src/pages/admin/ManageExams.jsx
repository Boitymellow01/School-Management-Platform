import { useFetch, fmtDate } from "../../hooks";
import Card from "../../components/Card";

export default function ManageExams() {
  const { data, error } = useFetch("/exams");
  return (
    <>
      <h2>Exam overview</h2>
      {error && <p className="error">{error}</p>}
      <Card>
        <table>
          <thead><tr><th>Title</th><th>Subject</th><th>Class</th><th>Date</th><th>Total</th><th>Marked</th></tr></thead>
          <tbody>
            {data?.map((e) => (
              <tr key={e._id}>
                <td>{e.title}</td><td>{e.subject}</td><td>{e.class?.name}</td>
                <td>{fmtDate(e.date)}</td><td>{e.totalMarks}</td><td>{e.results?.length || 0}</td>
              </tr>
            ))}
            {data?.length === 0 && <tr><td colSpan={6} className="muted">No exams.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}