import { createTheme } from '@mui/material';

/** One look for the shell and every module (also when a module runs standalone). */
export const GREEN = '#2e7d32';

export const theme = createTheme({
  palette: { primary: { main: GREEN } },
});

/** Series colours for ECharts, starting with the theme green. */
export const chartColors = [GREEN, '#66bb6a', '#00897b', '#9e9d24', '#546e7a'];
