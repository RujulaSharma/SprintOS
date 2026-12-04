import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Layers, ShieldCheck, ChartNoAxesCombined, Eye, EyeOff } from 'lucide-react';
import { Brand } from '../App';
import { useAuth } from '../context';
import { api, send, setToken } from '../lib/api';
export function AuthPage({ mode }: { mode: string }) {
  const { login, reload } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState('');
  const [resending, setResending] = useState(false);
  const titles: Record<string, [string, string]> = {
    login: ['Welcome back.', 'A fresh perspective on your work starts here.'],
    register: ['Good work starts together.', 'Create a workspace for your team’s next big idea.'],
    forgot: ['Let’s get you back in.', 'We’ll send a reset link to your email.'],
    reset: ['A fresh start.', 'Choose a new password for your account.'],
    verify: [
      'Check your email.',
      'Enter your six-digit verification code. It expires in 10 minutes.',
    ],
    'resend-verification': [
      'One more little step.',
      'We’ll send you a fresh six-digit verification code.',
    ],
  };
  useEffect(() => {
    setError('');
    setMessage('');
    setNotice('');
    setCode('');
    setVerificationEmail(location.state?.email || '');
    setCooldown(location.state?.sent ? 60 : 0);
  }, [mode, location.key]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  async function resendCode() {
    setResending(true);
    setError('');
    setNotice('');
    try {
      const r = await api('/auth/resend-verification', send('POST', { email: verificationEmail }));
      setNotice(r.data.message);
      setCode('');
      setCooldown(60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setResending(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (mode === 'login') {
        try {
          await login(String(data.email), String(data.password));
        } catch (e) {
          if ((e as Error).message === 'Please verify your email before signing in.') {
            navigate('/verify', { state: { email: String(data.email), sent: false } });
            return;
          }
          throw e;
        }
        navigate('/');
      } else {
        const path =
          mode === 'register'
            ? '/auth/register'
            : mode === 'forgot'
              ? '/auth/forgot'
              : mode === 'verify'
                ? '/auth/verify'
                : mode === 'resend-verification'
                  ? '/auth/resend-verification'
                  : '/auth/reset';
        const r = await api(path, send('POST', { ...data, token: params.get('token') }));
        if (mode === 'register' || mode === 'resend-verification') {
          navigate('/verify', { replace: true, state: { email: String(data.email), sent: true } });
        } else if (mode === 'verify') {
          setToken(r.data.accessToken);
          await reload();
          navigate('/', { replace: true });
        } else setMessage(r.data.message);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <div className="auth-story">
        <Link to="/welcome">
          <Brand />
        </Link>
        <div className="auth-pitch">
          <span className="eyebrow">LESS FRICTION. MORE FLOW.</span>
          <h1>
            Big ideas.
            <br />
            Clear plans.
            <br />
            <span>Better together.</span>
          </h1>
          <p>
            A calmer place to connect your projects, your people, and all the possibilities ahead.
          </p>
          <div className="auth-mini-board">
            <div className="mini-board-top">
              <span>
                <span className="online-dot" /> Website redesign
              </span>
              <span>✦ In flow</span>
            </div>
            <div className="mini-columns">
              {[
                ['To do', 'Map the experience', 'Define the details'],
                ['In progress', 'Bring ideas to life', 'Build something great'],
                ['Completed', 'Find our direction', 'Get everyone aligned'],
              ].map((col, i) => (
                <div key={col[0]}>
                  <small>
                    {col[0]} <span>2</span>
                  </small>
                  {col.slice(1).map((t, j) => (
                    <div className="mini-task" key={t}>
                      <i style={{ background: ['#c4b5fd', '#9acbbb', '#edc58d'][i] }} />
                      {t}
                      <span>
                        <span className="mini-lines" />
                        <span className="mini-avatar">{['SC', 'JM', 'AM'][(j + i) % 3]}</span>
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="auth-features">
            <span>
              <ShieldCheck size={16} /> Secure by design
            </span>
            <span>
              <Layers size={16} /> Built for your team
            </span>
          </div>
        </div>
        <small className="auth-copyright">
          © {new Date().getFullYear()} TaskFlow. A little clarity goes a long way.
        </small>
      </div>
      <div className="auth-form-side">
        <div className="auth-form">
          <span className="welcome-mark">✦</span>
          <h2>{titles[mode]?.[0]}</h2>
          <p>{titles[mode]?.[1]}</p>
          <form onSubmit={submit}>
            {mode === 'register' && (
              <>
                <label>
                  Full name
                  <input name="name" placeholder="Alex Morgan" required minLength={2} />
                </label>
                <label>
                  Workspace name
                  <input name="organization" placeholder="Acme Studio" required minLength={2} />
                </label>
              </>
            )}
            {mode !== 'reset' && (
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  required
                  {...(mode === 'verify'
                    ? {
                        value: verificationEmail,
                        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                          setVerificationEmail(e.target.value),
                      }
                    : {})}
                />
              </label>
            )}
            {mode === 'verify' && (
              <label>
                Verification code
                <input
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </label>
            )}
            {['login', 'register', 'reset'].includes(mode) && (
              <label>
                Password
                <div className="password-field">
                  <input
                    name="password"
                    type={show ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="At least 10 characters"
                    required
                    minLength={10}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label="Toggle password visibility"
                  >
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            )}
            {mode === 'login' && (
              <div className="auth-options">
                <span>
                  <ShieldCheck size={14} /> Secure workspace access
                </span>
                <Link to="/forgot">Forgot password?</Link>
              </div>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="form-success" role="status">
                <Check size={16} />
                {message}
              </p>
            )}
            {notice && (
              <p className="form-success" role="status">
                {notice}
              </p>
            )}
            <button className="btn primary auth-submit" disabled={busy || resending || !!message}>
              {busy
                ? 'Just a moment…'
                : mode === 'login'
                  ? 'Sign in to your workspace'
                  : mode === 'register'
                    ? 'Create your workspace'
                    : mode === 'forgot'
                      ? 'Send reset link'
                      : mode === 'reset'
                        ? 'Update password'
                        : mode === 'resend-verification'
                          ? 'Send verification code'
                          : 'Verify and open workspace'}
            </button>
            {mode === 'verify' && (
              <button
                className="btn auth-submit"
                type="button"
                onClick={resendCode}
                disabled={busy || resending || cooldown > 0 || !verificationEmail}
              >
                {resending
                  ? 'Sending code…'
                  : cooldown > 0
                    ? `Resend code in ${cooldown}s`
                    : 'Send a new code'}
              </button>
            )}
          </form>
          {mode === 'login' && (
            <p className="auth-switch">
              <Link to="/resend-verification">Need a verification code?</Link>
            </p>
          )}
          <p className="auth-switch">
            {mode === 'login' ? (
              <>
                New to TaskFlow? <Link to="/register">Create an account</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            )}
          </p>
          <div className="auth-note">
            <span>✧</span>
            <p>
              One workspace. A shared sense of progress.
              <br />
              Your best work is ahead of you.
            </p>
          </div>
        </div>
        <span className="auth-bottom">Thoughtfully built for teams that care.</span>
      </div>
    </div>
  );
}
export function Landing() {
  return (
    <div className="landing">
      <nav>
        <Brand />
        <div>
          <Link to="/login">Sign in</Link>
          <Link className="btn primary" to="/register">
            Get started
          </Link>
        </div>
      </nav>
      <section>
        <span className="eyebrow">YOUR WORK, IN FLOW</span>
        <h1>
          Make space for
          <br />
          <span>your best work.</span>
        </h1>
        <p>
          Bring your projects, people, and progress together.
          <br />
          Less chasing updates. More moving things forward.
        </p>
        <div>
          <Link className="btn primary" to="/register">
            Create your workspace
          </Link>
          <Link className="btn" to="/login">
            Open TaskFlow
          </Link>
        </div>
        <div className="landing-cards">
          {[
            {
              Icon: Layers,
              title: 'Everything, connected',
              text: 'Projects, tasks, and conversations with a shared sense of direction.',
            },
            {
              Icon: ChartNoAxesCombined,
              title: 'Progress you can see',
              text: 'Turn activity into clarity with real-time reports and team insights.',
            },
            {
              Icon: ShieldCheck,
              title: 'Room for everyone',
              text: 'A secure workspace with the right permissions for every teammate.',
            },
          ].map(({ Icon, title, text }) => (
            <article key={title}>
              <Icon size={24} />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
