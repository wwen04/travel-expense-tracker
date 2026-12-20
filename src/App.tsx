import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { ThemeSync } from './components/ThemeSync';
import { ToastProvider } from './components/ui/Toast';

export function App() {
  return (
    <ToastProvider>
      <ThemeSync />
      <RouterProvider router={router} />
    </ToastProvider>
  );
}
