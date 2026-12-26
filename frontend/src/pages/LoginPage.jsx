import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input } from 'antd';
import { Navigate, useLocation } from 'react-router-dom';
import { authApi } from '../api';
import { useAuth } from '../context/AuthContext';
import { Brand } from '../layouts/AppLayout';

// Sample accounts from database/seed.sql. Remove this list before real use.
const DEMO_PASSWORD = 'Password@123';
const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@example.com' },
  { label: 'HR', email: 'hr@example.com' },
  { label: 'Manager 1', email: 'manager1@example.com' },
  { label: 'Manager 2', email: 'manager2@example.com' },
  { label: 'Employee', email: 'employee1@example.com' },
];

export function LoginPage() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const [form] = Form.useForm();
  const login = useMutation({ mutationFn: authApi.login, onSuccess: signIn });

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  return (
    <div className="login">
      <section className="login-side">
        <Brand />
        <div className="login-board" aria-hidden="true">
          {[60, 60, 90, 90, 90, 30, 100, 100, 100, 80, 80, 0, 50, 50, 50, 50, 50, 100, 0, 0, 70, 70, 70, 100].map((value, index) => (
            <i key={index} style={{ '--fill': `${value}%` }} />
          ))}
        </div>
        <h1>Who is working on what, and who still has time.</h1>
      </section>
      <section className="login-form">
        <h2>Sign in</h2>
        <Form form={form} layout="vertical" size="large" onFinish={(values) => login.mutate(values)} requiredMark={false}>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Enter your email' }]}>
            <Input autoComplete="username" autoFocus />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true, message: 'Enter your password' }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={login.isPending}>Sign in</Button>
        </Form>
        <div className="demo-accounts">
          <p>Demo accounts fill in the form for you</p>
          {DEMO_ACCOUNTS.map(({ label, email }) => (
            <Button key={email} size="small" onClick={() => form.setFieldsValue({ email, password: DEMO_PASSWORD })}>{label}</Button>
          ))}
        </div>
      </section>
    </div>
  );
}
