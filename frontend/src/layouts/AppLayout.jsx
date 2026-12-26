import { LogoutOutlined, MenuOutlined } from '@ant-design/icons';
import { Button, Drawer } from 'antd';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ROLE_LABELS } from '../constants/enums';
import { useAuth } from '../context/AuthContext';
import { PAGES } from '../routes/navigation';

export const Brand = () => (
  <div className="brand"><img src="/favicon.svg" alt="" /><span>GloinntTech</span></div>
);

function Sidebar({ onNavigate }) {
  const { user, hasRole, signOut } = useAuth();
  return (
    <div className="sidebar">
      <Brand />
      <nav aria-label="Main">
        {PAGES.filter((page) => page.label && hasRole(...page.roles)).map((page) => (
          <NavLink key={page.path} to={page.path} end={page.path === '/'} onClick={onNavigate}>{page.icon}{page.label}</NavLink>
        ))}
      </nav>
      <div className="account">
        <div><strong>{user.name}</strong><span>{ROLE_LABELS[user.role]}</span></div>
        <Button type="text" icon={<LogoutOutlined />} onClick={signOut} aria-label="Sign out" title="Sign out" />
      </div>
    </div>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="app-shell">
      <aside><Sidebar /></aside>
      <div className="mobile-bar">
        <Button type="text" icon={<MenuOutlined />} aria-label="Open menu" onClick={() => setMenuOpen(true)} />
        <Brand />
      </div>
      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} placement="left" size={260} closable={false} styles={{ body: { padding: 0 } }}>
        <Sidebar onNavigate={() => setMenuOpen(false)} />
      </Drawer>
      <main><ErrorBoundary key={pathname}><Outlet /></ErrorBoundary></main>
    </div>
  );
}
