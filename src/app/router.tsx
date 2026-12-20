import { createHashRouter } from 'react-router-dom';
import { BoardPage } from '@/features/board/BoardPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TripPage } from '@/features/trip/TripPage';

export const router = createHashRouter([
  {
    path: '/',
    element: <BoardPage />,
  },
  {
    path: '/trips/:tripId',
    element: <TripPage />,
  },
  {
    path: '/settings',
    element: <SettingsPage />,
  },
]);
