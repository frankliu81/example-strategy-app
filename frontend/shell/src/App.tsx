import type { ManifestEntry } from '@app/module-sdk';
import {
  AppBar, Avatar, Box, Button, CircularProgress, Drawer, IconButton, List, ListItemButton,
  ListItemText, Menu, MenuItem, SvgIcon, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import { AppLogo, MessageCard } from '@app/ui';
import { useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ModuleHost, type LoadModule } from './ModuleHost';
import { AuthCallback, useSession } from './session';

const MENU_WIDTH = 200;
/** Below MUI's `md` breakpoint (900 px). */
export const PHONE_QUERY = '(max-width:899.95px)';

export function App({ title, modules, loadModule }: {
  title: string;
  modules: ManifestEntry[];
  loadModule: LoadModule;
}) {
  const sorted = [...modules].sort((a, b) => a.order - b.order);
  // Phone width (AC 24): the side menu becomes a drawer behind a menu button.
  const phone = useMediaQuery(PHONE_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);

  const menu = (
    <>
      <Toolbar />
      <List component="nav" aria-label="Modules">
        {sorted.map((m) => (
          <ListItemButton key={m.id} component={NavLink} to={`/${m.id}`} onClick={() => setMenuOpen(false)}
            sx={{ '&.active': { bgcolor: 'action.selected' } }}>
            <ListItemText primary={m.title} />
          </ListItemButton>
        ))}
      </List>
    </>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1, pt: 'env(safe-area-inset-top)' }}>
        <Toolbar>
          {phone && (
            <IconButton color="inherit" edge="start" aria-label="Open menu" onClick={() => setMenuOpen((o) => !o)} sx={{ mr: 1 }}>
              <MenuIcon />
            </IconButton>
          )}
          <AppLogo sx={{ mr: 1.5 }} />
          <Typography variant="h6" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>{title}</Typography>
          <Account compact={phone} />
        </Toolbar>
      </AppBar>
      {phone ? (
        <Drawer variant="temporary" open={menuOpen} onClose={() => setMenuOpen(false)}
          ModalProps={{ keepMounted: true }} sx={{ '& .MuiDrawer-paper': { width: MENU_WIDTH } }}>
          {menu}
        </Drawer>
      ) : (
        <Drawer variant="permanent" sx={{ width: MENU_WIDTH, flexShrink: 0, '& .MuiDrawer-paper': { width: MENU_WIDTH } }}>
          {menu}
        </Drawer>
      )}
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 1.5, md: 3 } }}>
        <Toolbar sx={{ mt: 'env(safe-area-inset-top)' }} />
        <Routes>
          {sorted[0] && <Route path="/" element={<Navigate to={`/${sorted[0].id}`} replace />} />}
          <Route path="/auth/callback" element={<AuthCallback />} />
          {sorted.map((m) => (
            <Route key={m.id} path={`/${m.id}/*`} element={<ModulePage entry={m} load={loadModule} />} />
          ))}
        </Routes>
      </Box>
    </Box>
  );
}

/** Menu (hamburger) icon, inline so the shell needs no icon package. */
function MenuIcon() {
  return (
    <SvgIcon>
      <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
    </SvgIcon>
  );
}

/** Private modules (requiresAuth) only load for a logged-in user (AC 6). */
function ModulePage({ entry, load }: { entry: ManifestEntry; load: LoadModule }) {
  const session = useSession();
  if (entry.requiresAuth && session.loading) return <CircularProgress />;
  if (entry.requiresAuth && !session.user) {
    return (
      <MessageCard
        severity="info"
        title={`Log in to see ${entry.title}`}
        message={session.enabled ? 'This section is private to your account.' : 'Login is not set up here (run make infra-deploy).'}
        action={session.enabled ? <Button onClick={session.login}>Log in with Google</Button> : undefined}
      />
    );
  }
  return <ModuleHost key={entry.id} entry={entry} load={load} />;
}

/** Header: Log in button, or the user's name with a Log out menu. */
function Account({ compact = false }: { compact?: boolean }) {
  const session = useSession();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!session.enabled || session.loading) return null;
  if (!session.user) {
    return <Button color="inherit" onClick={session.login}>Log in</Button>;
  }
  const { name, email } = session.user;
  return (
    <>
      <Button
        color="inherit"
        aria-label={`Account: ${name}`}
        onClick={(e) => setAnchor(e.currentTarget)}
        startIcon={<Avatar sx={{ width: 28, height: 28, bgcolor: 'primary.dark' }}>{name[0]}</Avatar>}
        sx={compact ? { minWidth: 0, '& .MuiButton-startIcon': { m: 0 } } : undefined}
      >
        {!compact && name}
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {email && <MenuItem disabled>{email}</MenuItem>}
        <MenuItem onClick={session.logout}>Log out</MenuItem>
      </Menu>
    </>
  );
}
