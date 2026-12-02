// Plain JS: vite.config.ts files import it, and Node cannot load .ts from a package.
/** Libraries the shell provides once to every module (one React, router, MUI, ECharts). */
const singleton = { singleton: true };

export const sharedDeps = {
  react: singleton,
  'react-dom': singleton,
  'react-router-dom': singleton,
  '@mui/material': singleton,
  '@emotion/react': singleton,
  '@emotion/styled': singleton,
  echarts: singleton,
};
