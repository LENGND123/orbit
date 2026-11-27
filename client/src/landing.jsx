import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Eclipse, LayoutGrid, MousePointer2 } from 'lucide-react';

const Board = lazy(() => import('./board'));
const features = [
  {
    icon: LayoutGrid,
    title: 'See what needs doing',
    body: 'Group tasks by stage. Open a card to see its owner, deadline, checklist, and discussion.',
  },
  {
    icon: MousePointer2,
    title: 'See changes as they happen',
    body: 'When a teammate moves or edits a card, everyone on the board sees it update.',
  },
  {
    icon: Activity,
    title: 'Spot work that’s falling behind',
    body: 'Check overdue tasks, see how work is assigned, and follow the last two weeks in burndown.',
  },
];
const questions = [
  [
    'Who is Orbit for?',
    'Orbit is for small teams and students who want to plan a project together on one board.',
  ],
  [
    'Do I need an account to try it?',
    'The demo board opens without an account. Changes you make there last until you leave that page. Create an account to save your own projects and invite teammates.',
  ],
  [
    'Can I use the board with a keyboard?',
    'Yes. Focus a card’s move handle, press Space to pick it up, use the arrow keys, and press Space to drop it. You can also change its column in task details.',
  ],
  [
    'How do I invite someone?',
    'Open Workspace settings, choose Member or Viewer, and create a link. Each link can be used once and expires after seven days.',
  ],
];

export default function Landing() {
  return (
    <div className="marketing">
      <section className="hero wrap">
        <div className="hero-copy">
          <p className="hero-kicker">Shared project boards</p>
          <h1>
            One board.
            <br />
            Everyone up to date<span>.</span>
          </h1>
          <p>
            Move a card and your team sees where it lands. Orbit keeps your tasks, decisions, and
            deadlines on the same board.
          </p>
          <div className="button-row">
            <Link className="primary" to="/register">
              Create a workspace
            </Link>
            <a className="secondary" href="#live-demo">
              Try the board
            </a>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="orbit-ring ring-one" />
          <div className="orbit-ring ring-two" />
          <div className="orbit-ring ring-three" />
          <div className="orbital-core">
            <Eclipse size={72} strokeWidth={1.3} />
          </div>
          <span className="orbit-point point-one" />
          <span className="orbit-point point-two" />
          <span className="orbit-point point-three" />
        </div>
      </section>
      <section className="demo-section wrap" id="live-demo" aria-labelledby="demo-title">
        <div className="demo-cap">
          <div>
            <h2 id="demo-title">Try the board</h2>
            <p>Move a task, open a card, or add one of your own.</p>
          </div>
          <Link to="/demo">Open full demo</Link>
        </div>
        <div className="demo-window">
          <Suspense
            fallback={
              <div className="board-skeleton" role="status">
                <span>Loading the demo board…</span>
                <i />
                <i />
                <i />
              </div>
            }
          >
            <Board sample embedded />
          </Suspense>
        </div>
      </section>
      <section className="wrap feature-section" id="features">
        <h2>Plan the work in one place.</h2>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, body }) => (
            <article key={title}>
              <Icon size={26} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="wrap how-section" id="how">
        <h2>Start with one project.</h2>
        <ol>
          <li>
            <h3>Create a workspace</h3>
            <p>Give your group a home and create a board for its first project.</p>
          </li>
          <li>
            <h3>Invite your team</h3>
            <p>Let teammates edit as members or follow along as viewers.</p>
          </li>
          <li>
            <h3>Move work forward</h3>
            <p>Add tasks, assign owners, and move cards as work gets done.</p>
          </li>
        </ol>
      </section>
      <section className="wrap pricing-section">
        <div>
          <h2>Start free</h2>
          <p>Create a workspace for your group and share your first board.</p>
        </div>
        <Link className="primary" to="/register">
          Create a free account
        </Link>
      </section>
      <section className="wrap faq-section" id="faq">
        <h2>Questions about Orbit</h2>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="wrap marketing-footer">
        <Link className="wordmark" to="/">
          <Eclipse aria-hidden="true" />
          Orbit
        </Link>
        <nav aria-label="Footer navigation">
          <a href="#features">Features</a>
          <a href="#live-demo">Live demo</a>
          <a href="#faq">FAQ</a>
          <Link to="/login">Sign in</Link>
        </nav>
      </footer>
    </div>
  );
}
