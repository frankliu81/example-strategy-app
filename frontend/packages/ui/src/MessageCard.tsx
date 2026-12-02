import { Alert, AlertTitle } from '@mui/material';
import type { ReactNode } from 'react';

/** Error or info card, e.g. when a module fails to load (app shell, AC 5). */
export function MessageCard({ title, message, severity = 'error', action }: {
  title: string;
  message: string;
  severity?: 'error' | 'info';
  action?: ReactNode;
}) {
  return (
    <Alert severity={severity} variant="outlined" action={action}>
      <AlertTitle>{title}</AlertTitle>
      {message}
    </Alert>
  );
}
