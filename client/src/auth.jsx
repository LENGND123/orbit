import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi, useSession } from './session';

const headings = {
  login: 'Sign in to Orbit',
  register: 'Create your account',
  forgot: 'Reset your password',
  reset: 'Set a new password',
};

export default function Auth() {
  const location = useLocation();
  const mode = location.pathname.slice(1);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    if (mode === 'reset') form.token = params.get('token');
    setError('');
    setBusy(true);
    try {
      const { data } = await authApi.post(`/${mode}`, form);
      if (mode === 'forgot')
        setMessage(
          'If the address belongs to an Orbit account, check your inbox for a reset link.',
        );
      else if (mode === 'reset') navigate('/login');
      else {
        useSession.getState().save(data.data);
        navigate(location.state?.returnTo || '/app', { replace: true });
      }
    } catch (failure) {
      setError(
        failure.response?.data?.error?.message || 'Orbit is unavailable. Try again in a moment.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <aside className="auth-aside">
        <p>Orbit</p>
        <strong>Everyone sees the same board.</strong>
        <p>Move a task and your team sees where it lands.</p>
      </aside>
      <div className="auth-main">
        <form onSubmit={submit} className="auth-form">
          <h1>{headings[mode]}</h1>
          {mode === 'register' && (
            <label>
              Name
              <input name="name" autoComplete="name" required maxLength={80} />
            </label>
          )}
          {mode !== 'reset' && (
            <label>
              Email
              <input name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
          )}
          {mode !== 'forgot' && (
            <label>
              {mode === 'reset' ? 'New password' : 'Password'}
              <input
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'login' ? undefined : 10}
                required
              />
            </label>
          )}
          {mode === 'login' && <Link to="/forgot">Forgot password?</Link>}
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? 'Working…'
              : {
                  login: 'Sign in',
                  register: 'Create account',
                  forgot: 'Send reset link',
                  reset: 'Set password',
                }[mode]}
          </button>
          {mode !== 'login' ? (
            <Link to="/login" state={location.state}>
              Back to sign in
            </Link>
          ) : (
            <Link to="/register" state={location.state}>
              Create an account
            </Link>
          )}
        </form>
      </div>
    </div>
  );
}
