import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { api } from './session';
import { failureMessage } from './settings';

export function SubtaskSuggestions({ projectId, append }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function generate(event) {
    const form = new FormData(event.currentTarget.form);
    const title = String(form.get('title') || '').trim();
    const description = String(form.get('description') || '').trim();
    if (!title || description.length < 5) {
      setError('Add a title and at least five characters of description first.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post(`/ai/${projectId}/subtasks`, { title, description });
      setItems(data.data.items);
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ai-panel">
      <button type="button" onClick={generate} disabled={busy}>
        <Sparkles size={16} /> Generate subtasks
      </button>
      <p className="muted">Sends the task title and description to Gemini.</p>
      {busy && <p role="status">Gemini is drafting subtasks…</p>}
      {error && <p role="alert">{error}</p>}
      {items.length > 0 && (
        <>
          <ul>
            {items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              append(items);
              setItems([]);
            }}
          >
            Add suggestions
          </button>
        </>
      )}
    </div>
  );
}

export function BoardSummary({ projectId, onClose }) {
  const ref = useRef(null);
  const [state, setState] = useState({ busy: false, summary: '', error: '' });
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function generate() {
    setState({ busy: true, summary: '', error: '' });
    try {
      const { data } = await api.post(`/ai/${projectId}/summary`);
      setState({ busy: false, summary: data.data.summary, error: '' });
    } catch (failure) {
      setState({ busy: false, summary: '', error: failureMessage(failure) });
    }
  }
  return (
    <dialog
      ref={ref}
      className="commands"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="summary-title"
    >
      <div className="member-row">
        <h2 id="summary-title">Board summary</h2>
        <button type="button" onClick={onClose} aria-label="Close summary">
          <X size={19} />
        </button>
      </div>
      <p>
        Orbit sends the project name and up to 100 recent tasks' titles, statuses, priorities, and
        due dates to Gemini.
      </p>
      <div className="ai-panel">
        <button type="button" onClick={generate} disabled={state.busy}>
          <Sparkles size={16} /> Generate summary
        </button>
        {state.busy && <p role="status">Gemini is reading board progress…</p>}
        {state.error && <p role="alert">{state.error}</p>}
        {state.summary && <p role="status">{state.summary}</p>}
      </div>
    </dialog>
  );
}
