import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  PackageCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { notificationService } from '../services/notificationService';
import { NotificationItem, NotificationType } from '../types/models';
import { PremiumButton, PremiumLinkButton, Tilt3DCard } from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';

function getNotificationIcon(type: NotificationType) {
  switch (type) {
    case 'claim_approved':
      return {
        Icon: CheckCircle2,
        classes: 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-300',
      };
    case 'claim_rejected':
      return {
        Icon: XCircle,
        classes: 'bg-rose-500/15 border border-rose-400/30 text-rose-300',
      };
    case 'handover_verification':
      return {
        Icon: KeyRound,
        classes: 'bg-[#E2C792]/15 border border-[#E2C792]/30 text-[#E2C792]',
      };
    case 'handover_completed':
      return {
        Icon: PackageCheck,
        classes: 'bg-indigo-500/15 border border-indigo-400/30 text-indigo-300',
      };
    case 'matching_item_found':
      return {
        Icon: Sparkles,
        classes: 'bg-indigo-500/15 border border-indigo-400/30 text-[#E2C792]',
      };
    default:
      return {
        Icon: ClipboardCheck,
        classes: 'bg-white/8 border border-white/12 text-slate-200',
      };
  }
}

export const NotificationsPage: React.FC = () => {
  const { user, authReady } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubscribe = notificationService.subscribeNotifications(user.id, (list) => {
      setNotifications(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [authReady, user]);

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
  };

  const handleMarkOne = async (id: string) => {
    await notificationService.markAsRead(id);
  };

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              Notifications
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Claim updates, handover verification alerts, and smart item match notifications.
            </p>
          </div>
          <PremiumButton
            type="button"
            variant="secondary"
            onClick={handleMarkAllRead}
            iconLeft={<CheckCheck className="w-4 h-4 text-[#E2C792]" />}
            className="px-4 py-2 text-xs self-start sm:self-auto"
          >
            Mark All Read
          </PremiumButton>
        </div>

        <div className="flex gap-2 glass-obsidian p-1.5 rounded-2xl w-fit">
          {(
            [
              { key: 'all', label: `All (${notifications.length})` },
              {
                key: 'unread',
                label: `Unread (${notifications.filter((n) => !n.is_read).length})`,
              },
            ] as const
          ).map((t) => {
            const active = filter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setFilter(t.key)}
                className={`relative px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="notif-filter-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-48 rounded-3xl bg-white/[0.04] border border-white/8 animate-pulse" />
        ) : visible.length === 0 ? (
          <div className="glass-obsidian rounded-3xl p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="font-display font-bold text-base text-white">
              You&apos;re all caught up
            </h2>
            <p className="text-xs text-slate-400">
              Notifications for claim decisions, handover codes, and matching items will show here.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visible.map((notif) => {
              const { Icon, classes } = getNotificationIcon(notif.type);
              return (
                <li key={notif.id}>
                  <Tilt3DCard
                    maxTilt={3}
                    className={`rounded-2xl p-4 sm:p-5 ${
                      notif.is_read ? '' : 'ring-1 ring-indigo-400/40 bg-indigo-500/8'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${classes}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="font-display font-bold text-sm text-white">
                              {notif.title}
                            </h2>
                            {!notif.is_read && (
                              <span className="px-2 py-0.5 rounded-md bg-[#E2C792] text-slate-950 text-[10px] font-bold">
                                New
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            {notif.message}
                          </p>
                          <div className="text-[11px] text-slate-400 mt-1.5">
                            {formatRelativeTime(notif.created_at)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!notif.is_read && (
                          <PremiumButton
                            type="button"
                            variant="secondary"
                            onClick={() => handleMarkOne(notif.id)}
                            className="px-3 py-1.5 text-xs"
                          >
                            Mark Read
                          </PremiumButton>
                        )}
                        {notif.related_claim_id ? (
                          <PremiumLinkButton
                            to="/claims"
                            variant="primary"
                            className="px-3.5 py-1.5 text-xs"
                          >
                            Open Claim
                          </PremiumLinkButton>
                        ) : notif.related_item_id ? (
                          <PremiumLinkButton
                            to={`/items/${notif.related_item_id}`}
                            variant="primary"
                            className="px-3.5 py-1.5 text-xs"
                          >
                            View Item
                          </PremiumLinkButton>
                        ) : null}
                      </div>
                    </div>
                  </Tilt3DCard>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
};
