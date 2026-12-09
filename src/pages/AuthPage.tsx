import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  Home,
  IdCard,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  Users,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { DEMO_CREDENTIALS } from '../services/demoStore';
import { BrandLogo } from '../components/ui/BrandLogo';
import { CampusBackpackScene } from '../components/three/CampusBackpackScene';
import { AmbientHorizonCanvas } from '../components/three/AmbientHorizonCanvas';
import {
  PremiumButton,
  PremiumLinkButton,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';

const loginSchema = z.object({
  college_email: z.string().email('Please enter a valid college email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  remember_me: z.boolean().optional(),
});

const signupSchema = z
  .object({
    full_name: z.string().min(2, 'Full name must be at least 2 characters.'),
    college_email: z.string().email('Please enter a valid college email address.'),
    student_id: z.string().min(4, 'Student ID is required (e.g. STU-2026-0412).'),
    department: z.string().min(2, 'Please enter your department.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

type LoginFormValues = z.infer<typeof loginSchema>;
type SignupFormValues = z.infer<typeof signupSchema>;

export const AuthPage: React.FC = () => {
  const { login, register: registerUser, loginWithProvider, isDemo } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      college_email: '',
      password: '',
      remember_me: true,
    },
  });

  const signupForm = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      full_name: '',
      college_email: '',
      student_id: '',
      department: '',
      password: '',
      confirm_password: '',
    },
  });

  const onLoginSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      const loggedIn = await login(values);
      navigate(loggedIn.role === 'admin' || loggedIn.role === 'staff' ? '/admin' : '/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const onSignupSubmit = async (values: SignupFormValues) => {
    setAuthError(null);
    try {
      await registerUser({
        full_name: values.full_name,
        college_email: values.college_email,
        student_id: values.student_id,
        department: values.department,
        password: values.password,
      });
      navigate('/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  const handleQuickDemoLogin = async (cred: (typeof DEMO_CREDENTIALS)[number]) => {
    setAuthError(null);
    setTab('login');
    loginForm.setValue('college_email', cred.email);
    loginForm.setValue('password', cred.password);
    try {
      const loggedIn = await login({
        college_email: cred.email,
        password: cred.password,
        remember_me: true,
      });
      navigate(loggedIn.role === 'staff' || loggedIn.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo login failed.');
    }
  };

  const handleProviderLogin = async (provider: 'google' | 'college') => {
    setAuthError(null);
    try {
      await loginWithProvider(provider, 'student');
      navigate('/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Provider login failed.');
    }
  };

  return (
    <div className="min-h-screen bg-[#07090F] obsidian-grid-bg text-slate-100 flex flex-col relative overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none z-0">
        <AmbientHorizonCanvas density={40} className="opacity-70" />
      </div>

      {/* Top Header */}
      <header className="relative z-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo variant="light-header" showTagline={true} />
          </Link>
        </div>

        <PremiumLinkButton
          to="/"
          variant="secondary"
          iconLeft={<Home className="w-4 h-4 text-[#E2C792]" />}
          className="px-4 py-2 rounded-full text-xs sm:text-sm whitespace-nowrap shrink-0"
        >
          Back to Home
        </PremiumLinkButton>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Hero Column */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl leading-[1.08] tracking-tight text-white text-balance">
              Lost Something?
              <br />
              <span className="bg-gradient-to-r from-[#E2C792] via-[#F3D8A4] to-indigo-300 bg-clip-text text-transparent">
                Let&apos;s Find It.
              </span>
            </h1>
            <p className="text-base text-slate-300 mt-3 max-w-md leading-relaxed">
              Your campus-powered platform to report, discover and recover lost belongings.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Tilt3DCard maxTilt={5} className="rounded-2xl p-3.5">
              <div className="flex items-center gap-2 font-display font-bold text-xs text-white">
                <ShieldCheck className="w-4 h-4 text-indigo-300" />
                Safe &amp; Secure
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Your privacy first</p>
            </Tilt3DCard>
            <Tilt3DCard maxTilt={5} className="rounded-2xl p-3.5">
              <div className="flex items-center gap-2 font-display font-bold text-xs text-white">
                <Zap className="w-4 h-4 text-[#E2C792]" />
                Quick Process
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Report &amp; Claim easily</p>
            </Tilt3DCard>
            <Tilt3DCard maxTilt={5} className="rounded-2xl p-3.5">
              <div className="flex items-center gap-2 font-display font-bold text-xs text-white">
                <Users className="w-4 h-4 text-emerald-300" />
                Campus Community
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Together we help</p>
            </Tilt3DCard>
          </div>

          <div className="h-[260px] sm:h-[320px] rounded-3xl overflow-hidden bg-gradient-to-br from-[#0A0F1D] via-[#13192D] to-[#1A1B3A] border border-white/12 shadow-[0_28px_70px_-20px_rgba(0,0,0,0.85)]">
            <CampusBackpackScene variant="compact" showControls={false} />
          </div>
        </div>

        {/* Right Glassmorphic Auth Card */}
        <div className="lg:col-span-6">
          <div className="glass-obsidian rounded-3xl p-6 sm:p-8 max-w-lg mx-auto">
            <div className="flex items-center gap-3 mb-6">
              <BrandLogo variant="light-header" showTagline={false} />
            </div>

            {/* Segmented Login / Sign Up Tabs with shared layoutId indicator */}
            <div
              className="grid grid-cols-2 p-1 rounded-full bg-[#0A0F1A] border border-white/10 mb-6"
              role="tablist"
            >
              {(['login', 'signup'] as const).map((itemTab) => {
                const active = tab === itemTab;
                return (
                  <button
                    key={itemTab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTab(itemTab);
                      setAuthError(null);
                    }}
                    className={`relative py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-tab-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35 shadow-md"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">
                      {itemTab === 'login' ? 'Login' : 'Sign Up'}
                    </span>
                  </button>
                );
              })}
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-200 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            {tab === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-200 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
                      type="email"
                      placeholder="Enter your college email"
                      {...loginForm.register('college_email')}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                  {loginForm.formState.errors.college_email && (
                    <p className="text-xs text-rose-400 mt-1">
                      {loginForm.formState.errors.college_email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-200 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter your password"
                      {...loginForm.register('password')}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl input-obsidian text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E2C792] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-rose-400 mt-1">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      {...loginForm.register('remember_me')}
                      className="rounded border-white/20 bg-[#0A0F1A] text-indigo-500 focus:ring-indigo-500"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotSubmitted(false);
                      setForgotModalOpen(true);
                    }}
                    className="font-semibold text-[#E2C792] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                <PremiumButton
                  type="submit"
                  variant="primary"
                  loading={loginForm.formState.isSubmitting}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="w-full py-3 rounded-full text-sm"
                >
                  {loginForm.formState.isSubmitting ? 'Signing in...' : 'Login'}
                </PremiumButton>

                <div className="relative flex items-center py-2">
                  <div className="flex-grow border-t border-white/10" />
                  <span className="px-3 text-xs text-slate-400">or continue with</span>
                  <div className="flex-grow border-t border-white/10" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleProviderLogin('google')}
                    className="btn-futuristic-secondary py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span className="font-bold text-[#E2C792]">G</span>
                    Continue with Google
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProviderLogin('college')}
                    className="btn-futuristic-secondary py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4 text-indigo-300" />
                    College Login
                  </button>
                </div>

                <p className="text-center text-xs text-slate-400 pt-1">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setTab('signup')}
                    className="font-semibold text-[#E2C792] hover:underline cursor-pointer"
                  >
                    Sign Up &rarr;
                  </button>
                </p>
              </form>
            ) : (
              <form
                onSubmit={signupForm.handleSubmit(onSignupSubmit)}
                className="space-y-3.5"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-name"
                        type="text"
                        placeholder="Aarav Sharma"
                        {...signupForm.register('full_name')}
                        className="w-full pl-9 pr-3 py-2 rounded-xl input-obsidian text-sm"
                      />
                    </div>
                    {signupForm.formState.errors.full_name && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {signupForm.formState.errors.full_name.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="signup-id"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Student ID
                    </label>
                    <div className="relative">
                      <IdCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="signup-id"
                        type="text"
                        placeholder="STU-2026-0412"
                        {...signupForm.register('student_id')}
                        className="w-full pl-9 pr-3 py-2 rounded-xl input-obsidian text-sm"
                      />
                    </div>
                    {signupForm.formState.errors.student_id && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {signupForm.formState.errors.student_id.message}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    College Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="signup-email"
                      type="email"
                      placeholder="name@campus.edu"
                      {...signupForm.register('college_email')}
                      className="w-full pl-9 pr-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                  {signupForm.formState.errors.college_email && (
                    <p className="text-[11px] text-rose-400 mt-0.5">
                      {signupForm.formState.errors.college_email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-dept"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    Department
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="signup-dept"
                      type="text"
                      placeholder="Computer Science & Engineering"
                      {...signupForm.register('department')}
                      className="w-full pl-9 pr-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                  {signupForm.formState.errors.department && (
                    <p className="text-[11px] text-rose-400 mt-0.5">
                      {signupForm.formState.errors.department.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="signup-pass"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Password
                    </label>
                    <input
                      id="signup-pass"
                      type="password"
                      placeholder="Min 8 characters"
                      {...signupForm.register('password')}
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                    {signupForm.formState.errors.password && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {signupForm.formState.errors.password.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="signup-confirm"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="signup-confirm"
                      type="password"
                      placeholder="Repeat password"
                      {...signupForm.register('confirm_password')}
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                    {signupForm.formState.errors.confirm_password && (
                      <p className="text-[11px] text-rose-400 mt-0.5">
                        {signupForm.formState.errors.confirm_password.message}
                      </p>
                    )}
                  </div>
                </div>

                <PremiumButton
                  type="submit"
                  variant="primary"
                  loading={signupForm.formState.isSubmitting}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="w-full py-3 rounded-full text-sm"
                >
                  {signupForm.formState.isSubmitting
                    ? 'Creating Demo Account...'
                    : 'Create Account'}
                </PremiumButton>
              </form>
            )}

            {/* Seeded / Demo Quick Sign-In Panel */}
            <div className="mt-6 pt-5 border-t border-white/10">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold text-white">
                  {isDemo ? 'Demo-Only Quick Sign In' : 'Seeded Test Accounts'}
                </span>
                <span className="text-[11px] font-medium text-[#E2C792]">
                  {isDemo ? 'Local Demo Adapter' : 'Real Backend Login (JWT)'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {DEMO_CREDENTIALS.map((cred) => (
                  <button
                    key={cred.role}
                    type="button"
                    onClick={() => handleQuickDemoLogin(cred)}
                    className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-indigo-500/15 border border-white/10 hover:border-[#E2C792]/40 text-left transition-all cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[#E2C792]">{cred.label}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{cred.email}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Forgot Password Modal */}
      <AnimatePresence>
        {forgotModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="glass-obsidian rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <h2 id="forgot-title" className="font-display font-bold text-lg text-white">
                Reset Campus Password
              </h2>
              {forgotSubmitted ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-300">
                    In production API mode, a reset link is dispatched to{' '}
                    <span className="font-semibold text-white">{forgotEmail}</span>. In Demo Mode,
                    use the Demo-Only Quick Sign In buttons on the login card.
                  </p>
                  <PremiumButton
                    type="button"
                    variant="primary"
                    onClick={() => setForgotModalOpen(false)}
                    className="w-full py-2.5 text-sm"
                  >
                    Back to Login
                  </PremiumButton>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!forgotEmail.trim()) return;
                    await authService.forgotPassword(forgotEmail.trim());
                    setForgotSubmitted(true);
                  }}
                  className="space-y-3"
                >
                  <p className="text-xs text-slate-300">
                    Enter your registered college email address to receive password reset
                    instructions.
                  </p>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="student@campus.edu"
                    className="w-full px-3.5 py-2.5 rounded-xl input-obsidian text-sm"
                  />
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setForgotModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-white/12 text-xs font-semibold text-slate-300 hover:bg-white/6 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <PremiumButton type="submit" variant="primary" className="px-4 py-2 text-xs">
                      Send Reset Link
                    </PremiumButton>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
