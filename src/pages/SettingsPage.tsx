import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  HelpCircle,
  Lock,
  LogOut,
  PencilLine,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { notificationService } from '../services/notificationService';
import { NotificationPreferences } from '../types/models';
import { PremiumButton, Tilt3DCard } from '../components/ui/MotionPrimitives';

const FAQS = [
  {
    q: 'How does the portal protect my email and phone number?',
    a: 'Public item listings never include reporter emails, phone numbers, or student IDs. Ownership is verified privately through Help-Desk staff.',
  },
  {
    q: 'What is a one-time handover verification code?',
    a: 'When Help-Desk staff approve your claim proof, the system generates a unique code (e.g., CLF-4829) visible only in your My Claims page. Present it at the Help-Desk to pick up your item.',
  },
  {
    q: 'How do I find stationery found at the Library?',
    a: 'Open Browse Items, select Found under status, Stationery under Category, and Library under Location.',
  },
  {
    q: 'Can students access the Admin Panel?',
    a: 'No. Only staff and admin roles can inspect private claim proofs, approve/reject claims, or confirm handovers. Firestore Security Rules enforce this strictly.',
  },
];

export const SettingsPage: React.FC = () => {
  const { user, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'help' ? 'help' : 'profile';

  const [tab, setTab] = useState<'profile' | 'security' | 'notifications' | 'help'>(initialTab);
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    matching_items: true,
    claim_updates: true,
    handover_reminders: true,
    email_digest: false,
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    student_id: user?.student_id || '',
    department: user?.department || '',
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name,
        student_id: user.student_id,
        department: user.department,
      });
    }
  }, [user]);

  useEffect(() => {
    if (searchParams.get('tab') === 'help') {
      setTab('help');
    }
  }, [searchParams]);

  useEffect(() => {
    notificationService.getPreferences().then(setPrefs).catch(() => {});
  }, []);

  const handleTogglePref = async (key: keyof NotificationPreferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    await notificationService.updatePreferences(next);
    setSavedNotice('Notification preferences saved.');
    window.setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (profileForm.full_name.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    if (profileForm.student_id.trim().length < 3) {
      setProfileError('Student / Staff ID must be at least 3 characters.');
      return;
    }
    if (profileForm.department.trim().length < 2) {
      setProfileError('Department must be at least 2 characters.');
      return;
    }

    setProfileSaving(true);
    try {
      await updateProfile({
        full_name: profileForm.full_name,
        student_id: profileForm.student_id,
        department: profileForm.department,
      });
      setEditingProfile(false);
      setSavedNotice('Profile details updated in Firestore.');
      window.setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (passwordForm.next.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setPasswordError('New passwords do not match.');
      return;
    }
    try {
      await authService.changePassword(passwordForm.current, passwordForm.next);
      setPasswordForm({ current: '', next: '', confirm: '' });
      setSavedNotice('Password updated successfully.');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
            Settings &amp; Help Centre
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your profile, notification preferences, privacy controls, and campus help FAQs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 glass-obsidian p-2 rounded-2xl">
          {[
            { id: 'profile', label: 'Profile', icon: UserIcon },
            { id: 'security', label: 'Password & Privacy', icon: Lock },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'help', label: 'Help Centre & FAQ', icon: HelpCircle },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id as typeof tab);
                  if (t.id === 'help') setSearchParams({ tab: 'help' });
                  else setSearchParams({});
                }}
                className={`relative px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        {savedNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs font-medium text-emerald-200">
            {savedNotice}
          </div>
        )}

        {tab === 'profile' && (
          <div className="glass-obsidian rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-lg text-white">Campus Member Profile</h2>
              {!editingProfile && (
                <PremiumButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setProfileError(null);
                    setEditingProfile(true);
                  }}
                  iconLeft={<PencilLine className="w-3.5 h-3.5 text-[#E2C792]" />}
                  className="px-3.5 py-2 text-xs"
                >
                  Edit Profile
                </PremiumButton>
              )}
            </div>

            {editingProfile ? (
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                {profileError && (
                  <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200">
                    {profileError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      value={profileForm.full_name}
                      onChange={(e) =>
                        setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-id"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Student / Staff ID
                    </label>
                    <input
                      id="prof-id"
                      type="text"
                      required
                      value={profileForm.student_id}
                      onChange={(e) =>
                        setProfileForm((prev) => ({ ...prev, student_id: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-dept"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Department
                    </label>
                    <input
                      id="prof-dept"
                      type="text"
                      required
                      value={profileForm.department}
                      onChange={(e) =>
                        setProfileForm((prev) => ({ ...prev, department: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <PremiumButton
                    type="submit"
                    variant="primary"
                    loading={profileSaving}
                    iconLeft={<Save className="w-3.5 h-3.5" />}
                    className="px-4 py-2 text-xs"
                  >
                    Save Changes
                  </PremiumButton>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="px-4 py-2 rounded-xl border border-white/12 text-xs font-semibold text-slate-300 hover:bg-white/6 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <Tilt3DCard maxTilt={4} className="p-4 rounded-2xl">
                  <div className="text-xs text-slate-400">Full Name</div>
                  <div className="font-semibold text-white mt-0.5">{user?.full_name}</div>
                </Tilt3DCard>
                <Tilt3DCard maxTilt={4} className="p-4 rounded-2xl">
                  <div className="text-xs text-slate-400">College Email (Private)</div>
                  <div className="font-semibold text-white mt-0.5">{user?.college_email}</div>
                </Tilt3DCard>
                <Tilt3DCard maxTilt={4} className="p-4 rounded-2xl">
                  <div className="text-xs text-slate-400">Student / Staff ID (Private)</div>
                  <div className="font-mono font-semibold text-[#E2C792] mt-0.5">
                    {user?.student_id}
                  </div>
                </Tilt3DCard>
                <Tilt3DCard maxTilt={4} className="p-4 rounded-2xl">
                  <div className="text-xs text-slate-400">Department &amp; Role</div>
                  <div className="font-semibold text-white mt-0.5 capitalize">
                    {user?.department} · {user?.role}
                  </div>
                </Tilt3DCard>
              </div>
            )}

            <div className="pt-4 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">Authenticated with Google Firebase</span>

              <PremiumButton
                type="button"
                variant="danger"
                onClick={handleLogout}
                iconLeft={<LogOut className="w-3.5 h-3.5" />}
                className="px-4 py-2 text-xs"
              >
                Logout
              </PremiumButton>
            </div>
          </div>
        )}

        {tab === 'security' && (
          <div className="space-y-5">
            <form onSubmit={handlePasswordSubmit} className="glass-obsidian rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-white">Change Password</h2>
              {passwordError && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200">
                  {passwordError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="pw-current"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    Current Password
                  </label>
                  <input
                    id="pw-current"
                    type="password"
                    required
                    value={passwordForm.current}
                    onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pw-new" className="block text-xs font-semibold text-slate-200 mb-1">
                    New Password
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    required
                    value={passwordForm.next}
                    onChange={(e) => setPasswordForm({ ...passwordForm, next: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pw-confirm"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="pw-confirm"
                    type="password"
                    required
                    value={passwordForm.confirm}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl input-obsidian text-sm"
                  />
                </div>
              </div>
              <PremiumButton type="submit" variant="primary" className="px-5 py-2.5 text-xs">
                Update Password
              </PremiumButton>
            </form>

            <div className="glass-obsidian rounded-3xl p-6 space-y-2">
              <div className="flex items-center gap-2 font-display font-bold text-base text-white">
                <ShieldCheck className="w-5 h-5 text-emerald-300" />
                Privacy Architecture
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Public item queries omit reporter emails, student IDs, and private claim proofs.
                Role checks and ownership isolation are enforced directly by Firebase Authentication
                and Cloud Firestore Security Rules.
              </p>
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="glass-obsidian rounded-3xl p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">Notification Preferences</h2>
            {[
              {
                key: 'matching_items' as const,
                title: 'Smart Matching Alerts',
                desc: 'Notify when a newly reported found item matches your lost report.',
              },
              {
                key: 'claim_updates' as const,
                title: 'Claim Decisions',
                desc: 'Receive instant alerts when Help-Desk staff approve or reject a claim.',
              },
              {
                key: 'handover_reminders' as const,
                title: 'Handover Verification Reminders',
                desc: 'Remind me to present my one-time CLF code at the Help-Desk.',
              },
              {
                key: 'email_digest' as const,
                title: 'Weekly Campus Summary',
                desc: 'Digest of unclaimed campus items matching your department.',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3 border-b last:border-b-0 border-white/8"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{item.title}</div>
                  <div className="text-xs text-slate-400">{item.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[item.key]}
                  aria-label={item.title}
                  onClick={() => handleTogglePref(item.key)}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer border ${
                    prefs[item.key]
                      ? 'bg-indigo-600 border-[#E2C792]/40'
                      : 'bg-slate-800 border-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'help' && (
          <div className="glass-obsidian rounded-3xl p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-white">
              Help Centre &amp; Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {FAQS.map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-2xl border border-white/10 p-4 bg-white/[0.03] hover:border-indigo-400/35 transition-colors"
                >
                  <summary className="font-display font-semibold text-sm text-white cursor-pointer">
                    {faq.q}
                  </summary>
                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">{faq.a}</p>
                </details>
              ))}
            </div>
            <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/25 p-4 text-xs text-slate-200">
              <strong className="text-[#E2C792]">Campus Help-Desk Hours:</strong> Mon–Sat · 9:00 AM
              – 6:00 PM · Main Block Ground Floor Counter.
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
