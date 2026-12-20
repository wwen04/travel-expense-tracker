import { createHashRouter, RouterProvider } from 'react-router-dom';

function PlaceholderBoard() {
  return (
    <main className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl bg-surface border border-border p-6 space-y-3 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
          Phase 1 Scaffold Ready
        </div>
        <h1 className="text-xl font-bold tracking-tight">Travel Expense Tracker</h1>
        <p className="text-sm text-muted-foreground">
          Offline-first two-ledger PWA initialized with Warm Ledger theme, Dexie, big.js, Vitest,
          and Workbox.
        </p>
        <div className="rounded-xl bg-subtle p-3 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Reporting currency</span>
          <span className="font-money font-bold">SGD</span>
        </div>
      </section>
    </main>
  );
}

const router = createHashRouter([
  {
    path: '/',
    element: <PlaceholderBoard />,
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
