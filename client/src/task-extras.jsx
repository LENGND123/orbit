import { useState } from 'react';
import { api } from './session';
import { failureMessage, useResource } from './settings';
import { SubtaskSuggestions } from './ai';

export function Subtasks({ initial, canWrite, projectId }) {
  const [items, setItems] = useState(() =>
    (initial || []).map((item) => ({ ...item, key: crypto.randomUUID() })),
  );
  return (
    <div className="subtasks">
      <h3>Subtasks</h3>
      {items.map((item, index) => (
        <div key={item.key} className="subtask">
          <input
            type="checkbox"
            name={`subtask-done-${index}`}
            defaultChecked={item.done}
            aria-label={`Mark subtask ${index + 1} done`}
          />
          <input
            name="subtask"
            defaultValue={item.title}
            maxLength={180}
            placeholder="Describe the next step"
            aria-label={`Subtask ${index + 1}`}
            onChange={(event) => {
              const title = event.target.value;
              setItems((current) =>
                current.map((value) => (value.key === item.key ? { ...value, title } : value)),
              );
            }}
          />
          {canWrite && (
            <button
              type="button"
              onClick={() =>
                setItems((current) => current.filter((value) => value.key !== item.key))
              }
              aria-label={`Remove subtask ${index + 1}`}
            >
              Remove
            </button>
          )}
        </div>
      ))}
      {canWrite && items.length < 50 && (
        <button
          type="button"
          onClick={() =>
            setItems((current) => [
              ...current,
              { key: crypto.randomUUID(), title: '', done: false },
            ])
          }
        >
          Add subtask
        </button>
      )}
      {canWrite && projectId && items.length <= 42 && (
        <SubtaskSuggestions
          projectId={projectId}
          append={(titles) => {
            setItems((current) =>
              [
                ...current,
                ...titles.map((title) => ({ title, done: false, key: crypto.randomUUID() })),
              ].slice(0, 50),
            );
          }}
        />
      )}
    </div>
  );
}

export default function TaskExtras({ endpoint, members, canWrite, revision }) {
  const [local, reload] = useState(0);
  const resource = useResource(endpoint, revision + local);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [download, setDownload] = useState(null);
  async function send(event, kind) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = data.get('body')?.trim();
    const mentions = members
      .filter(
        ({ user }) =>
          user && body?.toLocaleLowerCase().includes('@' + user.name.toLocaleLowerCase()),
      )
      .map(({ user }) => user._id);
    const payload = kind === 'comments' ? { body, mentions } : data;
    setBusy(true);
    setError('');
    try {
      await api.post(`${endpoint}/${kind}`, payload);
      form.reset();
      reload((value) => value + 1);
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  async function createDownload(asset) {
    try {
      const { data } = await api.get(`${endpoint}/attachments/${asset._id}`);
      setDownload({ name: asset.name, url: data.data.url });
    } catch (failure) {
      setError(failureMessage(failure));
    }
  }
  if (!resource.data)
    return resource.error ? (
      <p role="alert">
        {resource.error} <button onClick={resource.retry}>Retry</button>
      </p>
    ) : (
      <p role="status">Loading task history…</p>
    );
  return (
    <div className="task-extras">
      <section>
        <h3>Attachments</h3>
        {resource.data.task.attachments?.length ? (
          <ul>
            {resource.data.task.attachments.map((asset) => (
              <li key={asset._id}>
                <button type="button" onClick={() => createDownload(asset)}>
                  {asset.name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No files attached to this task.</p>
        )}
        {download && (
          <a href={download.url} target="_blank" rel="noreferrer">
            Download {download.name}
          </a>
        )}
        {canWrite && (
          <form onSubmit={(event) => send(event, 'attachments')}>
            <label>
              Choose a file (up to 5 MB)
              <input name="file" type="file" required />
            </label>
            <button disabled={busy}>Attach file</button>
          </form>
        )}
      </section>
      <section>
        <h3>Comments</h3>
        {resource.data.comments.length ? (
          <ul>
            {resource.data.comments.map((comment) => (
              <li className="comment" key={comment._id}>
                <strong>{comment.author?.name || 'Former teammate'}</strong>
                <p>{comment.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No comments yet.</p>
        )}
        {canWrite && (
          <form onSubmit={(event) => send(event, 'comments')}>
            <label>
              Add a comment
              <textarea
                name="body"
                required
                maxLength={4000}
                rows={3}
                placeholder="Use @ followed by a teammate’s full name to mention them."
              />
            </label>
            <button disabled={busy}>Post comment</button>
          </form>
        )}
      </section>
      <section>
        <h3>Activity</h3>
        {resource.data.activity.length ? (
          <ul>
            {resource.data.activity.map((item) => (
              <li className="activity" key={item._id}>
                {item.actor?.name || 'A teammate'} {item.action} this task{' '}
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Changes to this task will appear here.</p>
        )}
      </section>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
