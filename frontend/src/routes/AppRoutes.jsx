import { Button, Result, Spin } from 'antd';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Forbidden, NotFound } from '../components/States';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import { LoginPage } from '../pages/LoginPage';
import { PAGES } from './navigation';

/** Sends visitors to the login page, and back to where they were after it. */
function RequireLogin() {
  const { user, isLoading, error, retry, signOut } = useAuth();
  const location = useLocation();

  if (isLoading) return <div className="full-page"><Spin size="large" /></div>;
  if (error && error.status !== 401) {
    return (
      <Result status="warning" title="Could not start the app" subTitle={error.message}
        extra={[<Button key="retry" type="primary" onClick={() => retry()}>Try again</Button>, <Button key="out" onClick={signOut}>Sign out</Button>]} />
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function RequireRole({ roles, children }) {
  const { hasRole } = useAuth();
  return hasRole(...roles) ? children : <Forbidden />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireLogin />}>
        <Route element={<AppLayout />}>
          {PAGES.map(({ path, roles, element }) => (
            <Route key={path} path={path} element={<RequireRole roles={roles}>{element}</RequireRole>} />
          ))}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
