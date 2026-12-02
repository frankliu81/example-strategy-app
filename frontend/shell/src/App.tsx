import type { ManifestEntry } from '@app/module-sdk';
import {
  AppBar, Avatar, Box, Button, CircularProgress, Drawer, List, ListItemButton, ListItemText, Menu,
  MenuItem, Toolbar, Typography,
} from '@mui/material';
import { AppLogo, MessageCard } from '@app/ui';
import { useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { ModuleHost, type LoadModule } from './ModuleHost';
import { AuthCallback, useSession } from './session';

const MENU_WIDTH = 200;

export function App({ title, modules, loadModule }: {
  title: string;
  modules: ManifestEntry[];
  loadModule: LoadModule;
}) {
  const sorted = [...modules].sort((a, b) => a.order - b.order);
  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar>
          <AppLogo sx={{ mr: 1.5 }} />
          <Typography variant="h6" sx={{ flexGrow: 1 }}>{title}</Typography>
          <Account />
        </Toolbar>
      </AppBar>
      <Drawer variant="permanent" sx={{ width: MENU_WIDTH, '& .MuiDrawer-paper': { width: MENU_WIDTH } }}>
        <Toolbar />
        <List component="nav" aria-label="Modules">
          {sorted.map((m) => (
            <ListItemButton key={m.id} component={NavLink} to={`/${m.id}`}
              sx={{ '&.active': { bgcolor: 'action.selected' } }}>
              <ListItemText primary={m.title} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
      <Box component="main" sx={{ flexGrow: 1, p: 3 }}>
        <Toolbar />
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
function Account() {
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
        onClick={(e) => setAnchor(e.currentTarget)}
        startIcon={<Avatar sx={{ width: 28, height: 28, bgcolor: 'primary.dark' }}>{name[0]}</Avatar>}
      >
        {name}
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {email && <MenuItem disabled>{email}</MenuItem>}
        <MenuItem onClick={session.logout}>Log out</MenuItem>
      </Menu>
    </>
  );
}
