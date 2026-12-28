import { MessageSquareText } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link, NavLink, Route, Routes, useMatch } from 'react-router';
import { useExtractions, useHealth } from './api/hooks';
import { OPERATORS, setOperator, useOperator } from './api/operator';
import { ResetDemo } from './components/ResetDemo';
import { ToastArea } from './components/toast';
import { useCopilot } from './copilot/useCopilot';
import { AuditLog } from './pages/AuditLog';
import { Dashboard } from './pages/Dashboard';
import { Intake } from './pages/Intake';
import { Review } from './pages/Review';
import { TitlePage } from './pages/TitlePage';

const CopilotPanel = lazy(() => import('./copilot/CopilotPanel').then((m) => ({ default: m.CopilotPanel })));

const REPO_URL = 'https://github.com/milan-stanojevic-rs/studioops-copilot';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded px-3 text-sm font-medium ${isActive ? 'bg-white text-petrol' : 'text-white hover:bg-petrol-line'}`;

export function App() {
  const operator = useOperator();
  const health = useHealth();
  const pendingCount = useExtractions().data?.items.filter((r) => r.status === 'PENDING_REVIEW').length ?? 0;
  const titleId = useMatch('/titles/:id')?.params.id;
  const copilot = useCopilot();
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const isDemo = health.data?.aiMode === 'DEMO';

  return (
    <div className="flex h-dvh flex-col">
      <header className="app flex flex-wrap items-center gap-x-3 gap-y-2 bg-petrol px-4 py-2.5 text-white xl:gap-x-4 xl:px-6">
        <Link to="/" className="text-lg font-semibold whitespace-nowrap">StudioOps Copilot</Link>
        <nav aria-label="Main" className="flex gap-1 max-md:order-last max-md:w-full max-md:overflow-x-auto">
          <NavLink to="/" end className={navClass}>Titles</NavLink>
          <NavLink to="/intake" className={navClass}>
            Brief intake
            {pendingCount > 0 && (
              <span className="rounded-full bg-review-wash px-1.5 text-xs font-semibold text-review">
                {pendingCount}<span className="sr-only"> waiting for review</span>
              </span>
            )}
          </NavLink>
          <NavLink to="/audit" className={navClass}>Audit log</NavLink>
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-2 xl:gap-3">
          {isDemo && (
            <span title="No Claude API key is set, so built-in rules answer instead" className="text-sm text-white/80 max-sm:hidden">
              Demo Mode
            </span>
          )}
          {health.data?.canReset && <ResetDemo onReset={copilot.clear} />}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center rounded px-2 text-sm font-medium hover:bg-petrol-line"
          >
            GitHub
          </a>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-white/80 max-xl:sr-only">Acting as</span>
            <span className="relative inline-flex items-center">
              <select
                className="min-h-9 w-36 appearance-none text-ellipsis rounded border border-petrol-line bg-petrol pl-3 pr-8 text-sm text-white xl:w-auto"
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
              >
                {OPERATORS.map((o) => <option key={o.id} value={o.id}>{o.name}, {o.role}</option>)}
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-white/80"
              >
                <path d="M4 6l4 4 4-4" />
              </svg>
            </span>
          </label>
          <button
            type="button"
            aria-expanded={isCopilotOpen}
            onClick={() => setIsCopilotOpen((open) => !open)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded bg-white px-3 text-sm font-semibold text-petrol hover:bg-accent-wash"
          >
            <MessageSquareText size={16} aria-hidden /> <span className="max-sm:sr-only">Ask copilot</span>
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <ToastArea />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl p-4 sm:p-6">
            <Routes>
              <Route index element={<Dashboard />} />
              <Route path="titles/:id" element={<TitlePage key={titleId} />} />
              <Route path="intake" element={<Intake />} />
              <Route path="intake/:id" element={<Review />} />
              <Route path="audit" element={<AuditLog />} />
              <Route
                path="*"
                element={
                  <div className="space-y-3">
                    <h1 className="text-2xl font-semibold">Page not found</h1>
                    <Link to="/" className="font-medium text-accent underline underline-offset-2">Back to all titles</Link>
                  </div>
                }
              />
            </Routes>
          </div>
        </main>
        {isCopilotOpen && (
          <div className="max-lg:fixed max-lg:inset-0 max-lg:z-40 lg:w-[25rem] lg:shrink-0">
            <Suspense fallback={<p role="status" className="h-full bg-white p-4 text-sm text-soft">Opening copilot…</p>}>
              <CopilotPanel copilot={copilot} titleId={titleId} isDemo={isDemo} onClose={() => setIsCopilotOpen(false)} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}
