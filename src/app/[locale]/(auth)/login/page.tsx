import { LoginForm } from '@/features/auth/login-form';

export default function LoginPage() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="dong-son-pattern absolute -left-80 -top-80 size-[680px] opacity-20 sm:-left-72 sm:-top-72 sm:size-[880px] dark:opacity-15" />
      </div>
      <LoginForm />
    </>
  );
}
