import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import { Eclipse, Moon, Sun } from 'lucide-react';
import Auth from './auth';
import { api, authApi, refresh, useSession } from './session';
import { Invite, Notifications, Profile, WorkspaceSettings } from './settings';
import Landing from './landing';
import './style.css';

const Board = lazy(() => import('./board'));
const Analytics = lazy(() => import('./analytics'));

class RouteErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="intro">
        <h1>Orbit couldn’t open this page</h1>
        <p role="alert">Reload to try again, or go back to Orbit home.</p>
        <div className="button-row">
          <button onClick={() => window.location.reload()}>Reload page</button>
          <Link to="/">Orbit home</Link>
        </div>
      </section>
    );
  }
}

function Dashboard() {
  const { user, save } = useSession();
  const [error, setError] = useState('');
  const [items, setItems] = useState(null);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  async function load() {
    const [{ data }, notifications] = await Promise.all([
      api.get('/workspaces'),
      api.get('/users/me/notifications').catch(() => ({ data: { data: [] } })),
    ]);
    setItems(data.data);
    setUnread(notifications.data.data.filter((item) => !item.read).length);
  }
  useEffect(() => {
    if (user) load().catch(() => setError('Could not load your workspaces.'));
  }, [user]);
  async function create(event, path) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name');
    setBusy(true);
    setError('');
    try {
      await api.post(path, { name });
      form.reset();
      await load();
    } catch (failure) {
      setError(failure.response?.data?.error?.message || 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await authApi.post('/logout');
      save(null);
    } catch {
      setError('Could not sign out. Try again.');
    }
  }
  return (
    <section className="intro dashboard">
      <div className="dashboard-head">
        <div>
          <p className="eyebrow">{user.name}</p>
          <h1>Your workspaces</h1>
        </div>
        <div className="button-row">
          <Link className="notification-link" to="/app/notifications">
            Notifications{' '}
            {unread > 0 && (
              <span aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>
            )}
          </Link>
          <Link to="/app/profile">Profile</Link>
          <button onClick={logout}>Sign out</button>
        </div>
      </div>
      {error && (
        <p role="alert">
          {error}{' '}
          <button
            onClick={() => {
              setError('');
              load().catch(() => setError('Could not load your workspaces.'));
            }}
          >
            Retry
          </button>
        </p>
      )}
      {!items && !error && <p role="status">Loading workspaces…</p>}
      {items && items.workspaces.length === 0 && (
        <p>Give your team a place to keep its projects and tasks.</p>
      )}
      <form className="inline-form" onSubmit={(event) => create(event, '/workspaces')}>
        <label>
          New workspace
          <input name="name" placeholder="Fieldwork Studio" maxLength={80} required />
        </label>
        <button className="primary" disabled={busy}>
          Create workspace
        </button>
      </form>
      {items?.workspaces.map((workspace) => (
        <section className="workspace" key={workspace._id}>
          <div className="member-row">
            <h2>{workspace.name}</h2>
            <Link to={`/app/workspaces/${workspace._id}/settings`}>Workspace settings</Link>
          </div>
          {items.projects
            .filter((project) => project.workspaceId === workspace._id)
            .map((project) => (
              <Link key={project._id} to={`/app/projects/${project._id}`}>
                {project.name}
              </Link>
            ))}
          {workspace.members.find((member) => member.user === user.id)?.role !== 'Viewer' && (
            <form
              className="inline-form"
              onSubmit={(event) => create(event, `/workspaces/${workspace._id}/projects`)}
            >
              <label>
                New project
                <input name="name" placeholder="Studio launch" maxLength={80} required />
              </label>
              <button disabled={busy}>Add project</button>
            </form>
          )}
        </section>
      ))}
      {items && (
        <div className="metrics dashboard-details">
          <section className="workspace">
            <h2>Assigned to you</h2>
            {items.assigned.length ? (
              <ul>
                {items.assigned.map((task) => (
                  <li key={task._id}>
                    <Link to={`/app/projects/${task.projectId}?task=${task._id}`}>
                      {task.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Tasks you own will appear here.</p>
            )}
          </section>
          <section className="workspace">
            <h2>Recent activity</h2>
            {items.activity.length ? (
              <ul>
                {items.activity.map((item) => (
                  <li className="activity" key={item._id}>
                    {item.actor?.name || 'A teammate'} {item.action}{' '}
                    <Link to={`/app/projects/${item.projectId}?task=${item.taskId}`}>
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Task changes will appear here as your team works.</p>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function Protected({ children }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready)
    return (
      <p className="intro" role="status">
        Opening your workspace…
      </p>
    );
  if (!user)
    return (
      <Navigate to="/login" state={{ returnTo: location.pathname + location.search }} replace />
    );
  return children;
}

function ProjectBoard() {
  const { projectId } = useParams();
  return <Board key={projectId} />;
}

function Shell() {
  const location = useLocation();
  const [dark, setDark] = useState(
    () =>
      localStorage.getItem('orbit-theme') === 'dark' ||
      (!localStorage.getItem('orbit-theme') && matchMedia('(prefers-color-scheme: dark)').matches),
  );
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  function setTheme(value) {
    localStorage.setItem('orbit-theme', value ? 'dark' : 'light');
    setDark(value);
  }
  useEffect(() => {
    if (location.pathname.startsWith('/app') && !useSession.getState().ready)
      refresh().catch(() => {});
  }, [location.pathname]);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <Link className="wordmark" to="/">
          <Eclipse aria-hidden="true" />
          Orbit
        </Link>
        {location.pathname === '/' && (
          <nav className="marketing-nav" aria-label="Explore Orbit">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
        )}
        <nav aria-label="Account">
          <Link to={location.pathname.startsWith('/app') ? '/app' : '/login'}>
            {location.pathname.startsWith('/app') ? 'Workspace' : 'Sign in'}
          </Link>
          <button
            type="button"
            aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            onClick={() => setTheme(!dark)}
          >
            {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <RouteErrorBoundary key={location.pathname}>
          <Suspense
            fallback={
              <p className="intro" role="status">
                Opening board…
              </p>
            }
          >
            <Routes>
              <Route path="/" element={<Landing />} />
              {['login', 'register', 'forgot', 'reset'].map((path) => (
                <Route path={path} key={path} element={<Auth key={path} />} />
              ))}
              <Route path="demo" element={<Board sample />} />
              <Route
                path="app"
                element={
                  <Protected>
                    <Dashboard />
                  </Protected>
                }
              />
              <Route
                path="app/projects/:projectId"
                element={
                  <Protected>
                    <ProjectBoard />
                  </Protected>
                }
              />
              <Route
                path="app/projects/:projectId/analytics"
                element={
                  <Protected>
                    <Analytics />
                  </Protected>
                }
              />
              <Route
                path="app/workspaces/:workspaceId/settings"
                element={
                  <Protected>
                    <WorkspaceSettings />
                  </Protected>
                }
              />
              <Route
                path="app/profile"
                element={
                  <Protected>
                    <Profile dark={dark} setTheme={setTheme} />
                  </Protected>
                }
              />
              <Route
                path="app/notifications"
                element={
                  <Protected>
                    <Notifications />
                  </Protected>
                }
              />
              <Route
                path="app/invite/:token"
                element={
                  <Protected>
                    <Invite />
                  </Protected>
                }
              />
              <Route
                path="*"
                element={
                  <section className="intro">
                    <h1>Page not found</h1>
                    <Link to="/">Go to Orbit home</Link>
                  </section>
                }
              />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Shell />
  </BrowserRouter>,
);
