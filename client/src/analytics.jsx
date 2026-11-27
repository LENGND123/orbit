import { Link, useParams } from 'react-router-dom';
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useResource } from './settings';

const statusNames = { todo: 'Backlog', active: 'In progress or review', done: 'Done' };
export default function Analytics() {
  const { projectId } = useParams();
  const { data, error, retry } = useResource(`/analytics/${projectId}`);
  return (
    <section className="intro settings-page">
      <Link to={`/app/projects/${projectId}`}>Project board</Link>
      <h1>{data ? `${data.project} analytics` : 'Project analytics'}</h1>
      {error ? (
        <p role="alert">
          {error} <button onClick={retry}>Try again</button>
        </p>
      ) : !data ? (
        <p role="status">Counting tasks…</p>
      ) : (
        <>
          <div className="metrics">
            <section className="workspace">
              <h2>Tasks by status</h2>
              <ul>
                {Object.entries(statusNames).map(([key, label]) => (
                  <li className="member-row" key={key}>
                    {label}
                    <strong>{data.status.find((row) => row._id === key)?.count || 0}</strong>
                  </li>
                ))}
              </ul>
            </section>
            <section className="workspace">
              <h2>Tasks per person</h2>
              {data.members.length ? (
                <ul>
                  {data.members.map((row, index) => (
                    <li className="member-row" key={index}>
                      {row.name}
                      <strong>{row.count}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Assignments will appear here once people pick up tasks.</p>
              )}
            </section>
            <section className="workspace">
              <h2>Overdue tasks</h2>
              <strong className="metric">{data.overdue}</strong>
              <p>Open tasks with a due date before today.</p>
            </section>
          </div>
          <section className="workspace">
            <h2>14-day burndown</h2>
            <p>Open task count at the end of each UTC day.</p>
            <div aria-hidden="true">
              <ResponsiveContainer width="100%" height={248}>
                <LineChart data={data.burndown}>
                  <XAxis
                    dataKey="date"
                    tickFormatter={(date) => date.slice(5)}
                    tick={{ fill: 'var(--muted)', fontSize: 12 }}
                  />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
                  />
                  <Line
                    type="linear"
                    dataKey="remaining"
                    name="Open tasks"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary>Read daily task counts</summary>
              <ul>
                {data.burndown.map((day) => (
                  <li key={day.date}>
                    {day.date} · {day.remaining} open
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </>
      )}
    </section>
  );
}
