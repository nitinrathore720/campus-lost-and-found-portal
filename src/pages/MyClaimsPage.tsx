import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  MapPin,
  PackageCheck,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { claimService } from '../services/claimService';
import { ClaimStatus, ClaimWithItem } from '../types/models';
import { ItemThumbnail } from '../components/ui/ItemThumbnail';
import { ClaimStatusBadge } from '../components/ui/StatusBadge';
import {
  PremiumButton,
  PremiumLinkButton,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';

export const MyClaimsPage: React.FC = () => {
  const [claims, setClaims] = useState<ClaimWithItem[]>([]);
  const [filter, setFilter] = useState<'all' | ClaimStatus>('all');
  const [loading, setLoading] = useState(true);
  const [withdrawTarget, setWithdrawTarget] = useState<ClaimWithItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadClaims = async () => {
    setLoading(true);
    try {
      const list = await claimService.getMyClaims();
      setClaims(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, []);

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setActionError(null);
    try {
      await claimService.withdrawClaim(withdrawTarget.id);
      setWithdrawTarget(null);
      await loadClaims();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to withdraw claim.');
    }
  };

  const filteredClaims =
    filter === 'all' ? claims : claims.filter((c) => c.status === filter);

  const counts = {
    all: claims.length,
    pending: claims.filter((c) => c.status === 'pending').length,
    approved: claims.filter((c) => c.status === 'approved').length,
    rejected: claims.filter((c) => c.status === 'rejected').length,
    completed: claims.filter((c) => c.status === 'completed').length,
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              My Claims &amp; Handovers
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Track claim verification progress, view approved handover codes, or withdraw pending
              claims.
            </p>
          </div>
          <PremiumLinkButton
            to="/browse"
            variant="primary"
            className="px-4 py-2.5 text-xs whitespace-nowrap self-start sm:self-auto"
          >
            Browse Found Items
          </PremiumLinkButton>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 glass-obsidian p-2 rounded-2xl">
          {(
            [
              { key: 'all', label: `All (${counts.all})` },
              { key: 'pending', label: `Pending (${counts.pending})` },
              { key: 'approved', label: `Approved (${counts.approved})` },
              { key: 'rejected', label: `Rejected (${counts.rejected})` },
              { key: 'completed', label: `Completed Handover (${counts.completed})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="claims-filter-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {actionError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200"
          >
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-44 rounded-3xl bg-white/[0.04] border border-white/8 animate-pulse"
              />
            ))}
          </div>
        ) : filteredClaims.length === 0 ? (
          <div className="glass-obsidian rounded-3xl p-10 text-center space-y-3">
            <ClipboardCheck className="w-8 h-8 text-[#E2C792] mx-auto" />
            <h2 className="font-display font-bold text-lg text-white">No claims in this category</h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              When you submit a verification claim on a found campus item, its review timeline and
              handover code appear here.
            </p>
            <PremiumLinkButton
              to="/browse?type=found"
              variant="primary"
              className="px-5 py-2.5 text-xs"
            >
              Explore Found Items
            </PremiumLinkButton>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredClaims.map((claim) => {
              const stepIdx =
                claim.status === 'pending'
                  ? 1
                  : claim.status === 'approved'
                    ? 2
                    : claim.status === 'completed'
                      ? 3
                      : 1;

              return (
                <Tilt3DCard key={claim.id} maxTilt={3} className="rounded-3xl p-5 sm:p-6">
                  <article className="space-y-5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-20 rounded-2xl overflow-hidden shrink-0 bg-[#0B101C] border border-white/10">
                          <ItemThumbnail
                            src={claim.item?.photos[0]?.storage_path}
                            title={claim.item?.title || 'Campus Item'}
                            category={claim.item?.category || 'Other'}
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ClaimStatusBadge status={claim.status} />
                            <span className="text-xs text-slate-400">
                              Submitted {formatRelativeTime(claim.created_at)}
                            </span>
                          </div>
                          <h2 className="font-display font-bold text-lg text-white">
                            {claim.item?.title || 'Campus Item'}
                          </h2>
                          {claim.item && (
                            <div className="text-xs text-slate-300 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#E2C792]" />
                              <span>
                                {claim.item.location} · {claim.item.category}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {claim.status === 'pending' && (
                          <PremiumButton
                            type="button"
                            variant="secondary"
                            onClick={() => setWithdrawTarget(claim)}
                            className="px-3.5 py-2 text-xs hover:text-rose-300"
                          >
                            Withdraw Claim
                          </PremiumButton>
                        )}
                        {claim.item && (
                          <PremiumLinkButton
                            to={`/items/${claim.item.id}`}
                            variant="primary"
                            iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                            className="px-4 py-2 text-xs"
                          >
                            View Details
                          </PremiumLinkButton>
                        )}
                      </div>
                    </div>

                    {/* Handover Code Banner when Approved */}
                    {claim.status === 'approved' && claim.handover_code && (
                      <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <KeyRound className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-display font-bold text-sm text-white">
                              Ready for Pickup — One-Time Handover Code
                            </div>
                            <p className="text-xs text-emerald-200/85 mt-0.5">
                              Present this code and your campus ID at the Help-Desk to complete
                              handover.
                            </p>
                          </div>
                        </div>
                        <div className="font-mono font-bold text-lg px-4 py-2 rounded-xl bg-[#0A0F1A] border border-emerald-400/40 text-[#E2C792] tracking-wider text-center tabular-nums shadow-inner">
                          {claim.handover_code}
                        </div>
                      </div>
                    )}

                    {/* Reviewer Note if Rejected or Completed */}
                    {claim.reviewer_note && (
                      <div className="rounded-xl bg-white/[0.03] border border-white/10 px-4 py-2.5 text-xs text-slate-300">
                        <span className="font-semibold text-[#E2C792]">Help-Desk Note: </span>
                        {claim.reviewer_note}
                      </div>
                    )}

                    {/* Status Timeline */}
                    <div className="pt-3 border-t border-white/8">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: 'Claim Submitted', icon: Clock, done: true },
                          {
                            label: 'Help-Desk Review',
                            icon: ClipboardCheck,
                            done: stepIdx >= 1 && claim.status !== 'withdrawn',
                          },
                          {
                            label:
                              claim.status === 'rejected'
                                ? 'Not Approved'
                                : 'Approved & Code Issued',
                            icon: claim.status === 'rejected' ? XCircle : CheckCircle2,
                            done: stepIdx >= 2,
                            isError: claim.status === 'rejected',
                          },
                          {
                            label: 'Handover Completed',
                            icon: PackageCheck,
                            done: claim.status === 'completed',
                          },
                        ].map((stage) => {
                          const Icon = stage.icon;
                          return (
                            <div
                              key={stage.label}
                              className={`flex items-center gap-2 text-xs font-medium ${
                                stage.isError
                                  ? 'text-rose-400'
                                  : stage.done
                                    ? 'text-emerald-300'
                                    : 'text-slate-500'
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0" />
                              <span>{stage.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                </Tilt3DCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Withdraw Confirmation Modal */}
      <AnimatePresence>
        {withdrawTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="withdraw-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="glass-obsidian rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <h2 id="withdraw-title" className="font-display font-bold text-lg text-white">
                Withdraw Pending Claim?
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to withdraw your claim for{' '}
                <strong className="text-white">{withdrawTarget.item?.title}</strong>? You can
                submit a new claim later if needed.
              </p>
              <div className="flex justify-end gap-2">
                <PremiumButton
                  type="button"
                  variant="secondary"
                  onClick={() => setWithdrawTarget(null)}
                  className="px-4 py-2 text-xs"
                >
                  Keep Claim
                </PremiumButton>
                <PremiumButton
                  type="button"
                  variant="danger"
                  onClick={handleConfirmWithdraw}
                  className="px-4 py-2 text-xs"
                >
                  Withdraw Claim
                </PremiumButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
};
