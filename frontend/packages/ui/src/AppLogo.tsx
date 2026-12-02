import { SvgIcon, type SvgIconProps } from '@mui/material';

/** Chart with a line going up. Same drawing as shell/public/favicon.svg. */
export function AppLogo(props: SvgIconProps) {
  return (
    <SvgIcon {...props}>
      <path
        d="M3 3v18h18M7 15l4-4 3 3 6-7M15 7h5v5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </SvgIcon>
  );
}
