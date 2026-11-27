import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, useSession } from './session';

export const failureMessage = (error) =>
  error.response?.data?.error?.message || 'Orbit is unavailable. Try again.';

export function useResource(path, revision = 0) {
  const [result, setResult] = useState({ path, data: null, error: '' });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api
      .get(path, { signal: controller.signal })
      .then(({ data }) => setResult({ path, data: data.data, error: '' }))
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({ path, data: null, error: failureMessage(error) });
      });
    return () => controller.abort();
  }, [path, revision, attempt]);
  return {
    ...(result.path === path ? result : { data: null, error: '' }),
    retry: () => {
      setResult({ path, data: null, error: '' });
      retry((value) => value + 1);
    },
  };
}

function Pending({ resource }) {
  return resource.error ? (
    <p role="alert">
      {resource.error} <button onClick={resource.retry}>Try again</button>
    </p>
  ) : (
    <p role="status">Loading settings…</p>
  );
}

export function WorkspaceSettings() {
  const { workspaceId } = useParams();
  const user = useSession((state) => state.user);
  const endpoint = `/workspaces/${workspaceId}`;
  const [revision, reload] = useState(0);
  const resource = useResource(endpoint, revision);
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function change(id, role) {
    setError('');
    setBusy(true);
    try {
      await api.patch(`${endpoint}/members/${id}`, { role });
      reload((value) => value + 1);
      setNotice('Role updated.');
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  async function invite(event) {
    event.preventDefault();
    const { role, email } = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setLink('');
    setBusy(true);
    try {
      const { data } = await api.post(endpoint + '/invites', { role, email: email || undefined });
      setLink(data.data.link);
      setNotice(email ? 'Invite emailed.' : 'Invite link created.');
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  if (!resource.data)
    return (
      <section className="intro">
        <Pending resource={resource} />
      </section>
    );
  const { workspace, role } = resource.data;
  return (
    <section className="intro settings-page">
      <Link to="/app">Workspaces</Link>
      <h1>{workspace.name}</h1>
      <section className="workspace">
        <h2>Members</h2>
        {workspace.members
          .filter((member) => member.user)
          .map((member) => (
            <div className="member-row" key={member.user._id}>
              <span>{member.user.name}</span>
              {role === 'Admin' && member.user._id !== user.id ? (
                <select
                  aria-label={`Role for ${member.user.name}`}
                  value={member.role}
                  disabled={busy}
                  onChange={(event) => change(member.user._id, event.target.value)}
                >
                  {['Admin', 'Member', 'Viewer'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              ) : (
                <span>{member.role}</span>
              )}
            </div>
          ))}
      </section>
      {role === 'Admin' && (
        <section className="workspace">
          <h2>Invite a teammate</h2>
          <p>Each link can be used once and expires after seven days.</p>
          <form className="inline-form" onSubmit={invite}>
            <label>
              Email (optional)
              <input type="email" name="email" placeholder="teammate@example.com" />
            </label>
            <label>
              Role
              <select name="role">
                <option>Member</option>
                <option>Viewer</option>
              </select>
            </label>
            <button className="primary" disabled={busy}>
              Create invite
            </button>
          </form>
          {link && (
            <label>
              Invite link
              <input readOnly value={link} onFocus={(event) => event.target.select()} />
            </label>
          )}
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Invite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true);
    try {
      await api.post('/workspaces/invites/accept', { token });
      navigate('/app');
    } catch (failure) {
      setError(failureMessage(failure));
      setBusy(false);
    }
  }
  return (
    <section className="intro">
      <h1>Join your teammate's workspace</h1>
      <button className="primary" onClick={accept} disabled={busy}>
        Accept invite
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Profile({ dark, setTheme }) {
  const resource = useResource('/users/me');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { data } = await api.patch('/users/me', {
        name: raw.get('name'),
        notifications: raw.has('notifications'),
      });
      useSession.setState((state) => ({ user: { ...state.user, name: data.data.name } }));
      setNotice('Profile saved.');
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="intro settings-page">
      <Link to="/app">Workspaces</Link>
      <h1>Profile and preferences</h1>
      {!resource.data ? (
        <Pending resource={resource} />
      ) : (
        <form className="workspace profile-form" onSubmit={submit}>
          <label>
            Name
            <input name="name" defaultValue={resource.data.name} maxLength={80} required />
          </label>
          <p>{resource.data.email}</p>
          <label className="check">
            <input
              type="checkbox"
              name="notifications"
              defaultChecked={resource.data.notifications}
            />{' '}
            Notify me when a teammate mentions me
          </label>
          <button className="primary" disabled={busy}>
            Save profile
          </button>
        </form>
      )}
      <button onClick={() => setTheme(!dark)}>{dark ? 'Use light theme' : 'Use dark theme'}</button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Notifications() {
  const [revision, reload] = useState(0);
  const resource = useResource('/users/me/notifications', revision);
  const [error, setError] = useState('');
  async function mark(id) {
    try {
      await api.patch(`/users/me/notifications/${id}`);
      reload((value) => value + 1);
    } catch (failure) {
      setError(failureMessage(failure));
    }
  }
  return (
    <section className="intro settings-page">
      <Link to="/app">Workspaces</Link>
      <h1>Notifications</h1>
      {!resource.data ? (
        <Pending resource={resource} />
      ) : resource.data.length ? (
        <ul className="workspace">
          {resource.data.map((item) => (
            <li className="member-row" key={item._id}>
              <Link to={`/app/projects/${item.projectId}?task=${item.taskId}`}>
                {item.actor?.name || 'A teammate'} mentioned you in {item.title}
              </Link>
              {!item.read && <button onClick={() => mark(item._id)}>Mark as read</button>}
            </li>
          ))}
        </ul>
      ) : (
        <p>When a teammate mentions you in a comment, it will appear here.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
