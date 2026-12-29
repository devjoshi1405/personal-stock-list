import { Database, KeyRound, Receipt, Terminal } from 'lucide-react';

export function SetupNotice() {
  return (
    <div className="min-h-dvh bg-[#f6f5f1] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
            <Receipt className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Stock Bill Setup</h1>
            <p className="text-sm text-slate-500">Connect your Supabase project to get started</p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Supabase environment variables are missing or still set to placeholders in{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env</code>.
        </div>

        <ol className="mt-6 space-y-4 text-sm text-slate-700">
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
              1
            </span>
            <div>
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Database className="h-4 w-4 text-teal-700" />
                Create a Supabase project & run schema
              </p>
              <p className="mt-0.5 text-slate-600">
                Open <strong>SQL Editor</strong> in Supabase and run the entire{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                  supabase/schema.sql
                </code>{' '}
                file.
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
              2
            </span>
            <div>
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-teal-700" />
                Copy your URL & anon/publishable key
              </p>
              <p className="mt-0.5 text-slate-600">
                Copy{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                  .env.example
                </code>{' '}
                to{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">.env</code>{' '}
                and fill in:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">
{`VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key`}
              </pre>
              <p className="mt-1.5 text-xs text-rose-700">
                Never put your <code>service_role</code> key in <code>.env</code>.
              </p>
            </div>
          </li>

          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
              3
            </span>
            <div>
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Terminal className="h-4 w-4 text-teal-700" />
                Restart the dev server
              </p>
              <p className="mt-0.5 text-slate-600">
                Stop and re-run{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                  npm run dev
                </code>{' '}
                so Vite loads the new values.
              </p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
