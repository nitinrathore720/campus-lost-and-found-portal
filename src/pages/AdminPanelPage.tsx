import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  KeyRound,
  Lock,
  Package,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { claimService } from '../services/claimService';
import { itemService } from '../services/itemService';
import {
  ActivityLog,
  ClaimWithItem,
  DashboardStats,
  IssueReport,
  ItemStatus,
  PublicItem,
  User,
  UserRole,
} from '../types/models';
import { ClaimStatusBadge, ItemTypeBadge } from '../components/ui/StatusBadge';
import {
  AnimatedCounter,
  PremiumButton,
  PremiumLinkButton,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';
import { DEMO_REPORTER_ID } from '../data/demoItems';

export const AdminPanelPage: React.FC = () => {
  const { user } = useAuth();
  const isAuthorized = user?.role === 'staff' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<'claims' | 'handover' | 'items' | 'logs' | 'users'>('claims');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [claims, setClaims] = useState<ClaimWithItem[]>([]);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [members, setMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [handoverInputs, setHandoverInputs] = useState<Record<string, string>>({});

  const loadAdminData = async () => {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [s, c, it, iss, lg, mem] = await Promise.all([
        itemService.getDashboardStats(),
        claimService.getAllClaimsForStaff(),
        itemService.listItems({}),
        itemService.listIssueReports(),
        itemService.listActivityLogs(),
        isAdmin ? itemService.listAllUsers() : Promise.resolve([]),
      ]);
      setStats(s);
      setClaims(c);
      setItems(it);
      setIssues(iss);
      setLogs(lg);
      setMembers(mem);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  if (!isAuthorized) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto glass-obsidian rounded-3xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-white">
            Staff &amp; Admin Access Required
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Administrative claim verification, private proof review, and handover confirmations are
            enforced by Firebase Security Rules for authorized Campus Help-Desk staff and
            administrators.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <PremiumLinkButton to="/auth" variant="primary" className="px-5 py-2.5 text-xs">
              Sign In with Staff Account
            </PremiumLinkButton>
            <PremiumLinkButton to="/dashboard" variant="secondary" className="px-5 py-2.5 text-xs">
              Return to Dashboard
            </PremiumLinkButton>
          </div>
        </div>
      </AppShell>
    );
  }

  const handleDecision = async (claimId: string, decision: 'approved' | 'rejected') => {
    setError(null);
    setFeedback(null);
    try {
      const updated = await claimService.decideClaim(claimId, {
        decision,
        reviewer_note: reviewNotes[claimId] || undefined,
      });
      setFeedback(
        decision === 'approved'
          ? `Claim approved. Issued handover code: ${updated.handover_code}`
          : 'Claim marked as not approved.'
      );
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    }
  };

  const handleConfirmHandover = async (claim: ClaimWithItem) => {
    setError(null);
    setFeedback(null);
    const enteredCode = handoverInputs[claim.id] || claim.handover_code || '';
    try {
      await claimService.confirmHandover(claim.id, { handover_code: enteredCode });
      setFeedback(`Verified handover completed for "${claim.item?.title}".`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Handover verification failed.');
    }
  };

  const handleStatusChange = async (itemId: string, status: ItemStatus) => {
    setError(null);
    try {
      await itemService.updateItem(itemId, { status });
      setFeedback(`Updated item status to "${status}".`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update item status.');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    setError(null);
    try {
      await itemService.deleteItem(itemId);
      setFeedback('Removed item listing.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove listing.');
    }
  };

  const handleRoleUpdate = async (targetUser: User, nextRole: UserRole) => {
    setError(null);
    setFeedback(null);
    try {
      await itemService.updateUserRole(targetUser, nextRole);
      setFeedback(`Updated ${targetUser.full_name} to ${nextRole}.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member role.');
    }
  };

  const pendingClaims = claims.filter((c) => c.status === 'pending');
  const approvedClaims = claims.filter((c) => c.status === 'approved');

  const tabs: Array<{ id: typeof tab; label: string }> = [
    { id: 'claims', label: `Review Claims (${pendingClaims.length} pending)` },
    { id: 'handover', label: `Verify Handover (${approvedClaims.length})` },
    { id: 'items', label: `Manage Items (${items.length})` },
    { id: 'logs', label: `Reports & Activity (${issues.length})` },
    ...(isAdmin ? [{ id: 'users' as const, label: `Users & Roles (${members.length})` }] : []),
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E2C792] mb-1">
              <ShieldCheck className="w-4 h-4" />
              Help-Desk &amp; Administration Console
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              Claim Verification &amp; Operations
            </h1>
          </div>
          {!loading && (items.length === 0 || items.every((i) => i.reporter_id === DEMO_REPORTER_ID)) && (
            <PremiumButton
              type="button"
              variant="secondary"
              loading={seeding}
              onClick={async () => {
                setSeeding(true);
                setError(null);
                try {
                  const count = await itemService.seedInitialCampusItems();
                  setFeedback(
                    count > 0
                      ? `Loaded ${count} sample campus items into Firestore.`
                      : 'Sample campus items already initialized.'
                  );
                  await loadAdminData();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to seed sample items.');
                } finally {
                  setSeeding(false);
                }
              }}
              className="px-4 py-2.5 text-xs whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading Sample Items...' : 'Load Sample Campus Items'}
            </PremiumButton>
          )}
        </div>

        {/* Admin KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Reports', val: stats?.total_items ?? 0, icon: Package },
            { label: 'Pending Claims', val: stats?.pending_claims_total ?? 0, icon: ClipboardCheck },
            { label: 'Approved Claims', val: stats?.approved_claims_total ?? 0, icon: KeyRound },
            {
              label: 'Completed Handovers',
              val: stats?.completed_handovers_total ?? 0,
              icon: CheckCircle2,
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Tilt3DCard key={kpi.label} maxTilt={4} className="rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/25 text-[#E2C792] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-xl text-white tabular-nums">
                      {loading ? '—' : <AnimatedCounter value={kpi.val} />}
                    </div>
                    <div className="text-xs text-slate-400">{kpi.label}</div>
                  </div>
                </div>
              </Tilt3DCard>
            );
          })}
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs font-medium text-emerald-200">
            {feedback}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 glass-obsidian p-2 rounded-2xl">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-tab-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35 shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-64 rounded-3xl bg-white/[0.04] border border-white/8 animate-pulse" />
        ) : (
          <>
            {/* TAB 1: REVIEW CLAIMS */}
            {tab === 'claims' && (
              <div className="space-y-4">
                {claims.length === 0 ? (
                  <div className="glass-obsidian rounded-3xl p-8 text-center text-sm text-slate-400">
                    No claims submitted yet.
                  </div>
                ) : (
                  claims.map((claim) => (
                    <Tilt3DCard key={claim.id} maxTilt={3} className="rounded-3xl p-5 sm:p-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <ClaimStatusBadge status={claim.status} />
                              <span className="text-xs text-slate-400">
                                {formatRelativeTime(claim.created_at)}
                              </span>
                            </div>
                            <h2 className="font-display font-bold text-base text-white">
                              {claim.item?.title || 'Campus Item'}
                            </h2>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Claimant:{' '}
                              <strong className="text-slate-200">
                                {claim.claimant_summary?.full_name || 'Student'}
                              </strong>{' '}
                              ({claim.claimant_summary?.student_id} ·{' '}
                              {claim.claimant_summary?.department})
                            </div>
                          </div>
                          {claim.handover_code && (
                            <div className="font-mono text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                              Code: {claim.handover_code}
                            </div>
                          )}
                        </div>

                        <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/25 p-4 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#E2C792]">
                            <Lock className="w-3.5 h-3.5" />
                            Confidential Claimant Proof (Staff-Only)
                          </div>
                          <p className="text-sm text-slate-100 leading-relaxed">
                            {claim.private_proof}
                          </p>
                          {(claim.supporting_file_name || claim.supporting_file_url) && (
                            <div className="text-xs text-slate-300 pt-1 flex flex-wrap items-center gap-2">
                              <span>Attached File:</span>
                              <strong className="text-white">
                                {claim.supporting_file_name || 'Supporting Document'}
                              </strong>
                              {claim.supporting_file_url && (
                                <a
                                  href={claim.supporting_file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#E2C792] hover:underline font-semibold"
                                >
                                  Open File <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {claim.status === 'pending' && (
                          <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <input
                              type="text"
                              value={reviewNotes[claim.id] || ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [claim.id]: e.target.value }))
                              }
                              placeholder="Optional verification note for claimant..."
                              className="flex-1 px-3.5 py-2 rounded-xl input-obsidian text-xs"
                            />
                            <div className="flex gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDecision(claim.id, 'approved')}
                                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                Approve &amp; Issue Code
                              </button>
                              <PremiumButton
                                type="button"
                                variant="danger"
                                onClick={() => handleDecision(claim.id, 'rejected')}
                                iconLeft={<XCircle className="w-4 h-4" />}
                                className="px-4 py-2 text-xs"
                              >
                                Reject
                              </PremiumButton>
                            </div>
                          </div>
                        )}
                      </div>
                    </Tilt3DCard>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: VERIFY HANDOVER */}
            {tab === 'handover' && (
              <div className="space-y-4">
                {approvedClaims.length === 0 ? (
                  <div className="glass-obsidian rounded-3xl p-8 text-center text-sm text-slate-400">
                    No approved claims currently awaiting physical handover.
                  </div>
                ) : (
                  approvedClaims.map((claim) => (
                    <Tilt3DCard key={claim.id} maxTilt={3} className="rounded-3xl p-5 sm:p-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-emerald-300">
                            Expected Verification Code:{' '}
                            <span className="font-mono text-[#E2C792]">
                              {claim.handover_code}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-base text-white">
                            {claim.item?.title}
                          </h3>
                          <p className="text-xs text-slate-400">
                            Student: {claim.claimant_summary?.full_name} (
                            {claim.claimant_summary?.student_id})
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            aria-label={`Enter handover code for ${claim.item?.title}`}
                            value={handoverInputs[claim.id] ?? claim.handover_code ?? ''}
                            onChange={(e) =>
                              setHandoverInputs((prev) => ({
                                ...prev,
                                [claim.id]: e.target.value,
                              }))
                            }
                            placeholder="CLF-XXXX"
                            className="w-32 px-3 py-2 rounded-xl input-obsidian font-mono text-xs uppercase"
                          />
                          <PremiumButton
                            type="button"
                            variant="primary"
                            onClick={() => handleConfirmHandover(claim)}
                            className="px-4 py-2 text-xs whitespace-nowrap"
                          >
                            Confirm Handover
                          </PremiumButton>
                        </div>
                      </div>
                    </Tilt3DCard>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: MANAGE ITEMS */}
            {tab === 'items' && (
              <div className="glass-obsidian rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white/[0.04] border-b border-white/10 text-xs font-semibold text-slate-300">
                        <th className="py-3.5 px-4">Item</th>
                        <th className="py-3.5 px-4">Type</th>
                        <th className="py-3.5 px-4">Location &amp; Category</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-xs">
                      {items.map((item) => (
                        <tr key={item.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-3 px-4 font-semibold text-white">
                            <Link to={`/items/${item.id}`} className="hover:text-[#E2C792]">
                              {item.title}
                            </Link>
                          </td>
                          <td className="py-3 px-4">
                            <ItemTypeBadge type={item.type} />
                          </td>
                          <td className="py-3 px-4 text-slate-300">
                            {item.location} · {item.category}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Change status for ${item.title}`}
                              value={item.status}
                              onChange={(e) =>
                                handleStatusChange(item.id, e.target.value as ItemStatus)
                              }
                              className="px-2.5 py-1 rounded-lg input-obsidian text-xs"
                            >
                              <option value="active">active</option>
                              <option value="matched">matched</option>
                              <option value="claimed">claimed</option>
                              <option value="returned">returned</option>
                              <option value="closed">closed</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label={`Delete ${item.title}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: REPORTS & LOGS */}
            {tab === 'logs' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="glass-obsidian rounded-3xl p-5 space-y-3">
                  <h2 className="font-display font-bold text-base text-white">
                    Reported Content Issues
                  </h2>
                  {issues.length === 0 ? (
                    <p className="text-xs text-slate-400">No open issue reports.</p>
                  ) : (
                    <ul className="space-y-3">
                      {issues.map((iss) => (
                        <li
                          key={iss.id}
                          className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/8 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white">{iss.reason}</span>
                            <span className="text-[11px] font-semibold uppercase text-[#E2C792]">
                              {iss.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300">{iss.details}</p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <Link
                              to={`/items/${iss.item_id}`}
                              className="text-[11px] font-semibold text-indigo-300 hover:underline"
                            >
                              View Reported Listing
                            </Link>
                            {iss.status === 'open' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await itemService.resolveIssueReport(iss.id);
                                  await loadAdminData();
                                }}
                                className="text-xs font-semibold text-emerald-300 hover:underline cursor-pointer"
                              >
                                Mark Resolved
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="glass-obsidian rounded-3xl p-5 space-y-3">
                  <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#E2C792]" />
                    Recent Activity Logs
                  </h2>
                  <ul className="space-y-2.5 max-h-96 overflow-y-auto">
                    {logs.map((log) => (
                      <li
                        key={log.id}
                        className="p-3 rounded-xl bg-white/[0.03] border border-white/8 text-xs flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-white">{log.action}</div>
                          <div className="text-slate-400 mt-0.5">
                            {log.actor_name} ({log.actor_role}) · {log.target_label}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 whitespace-nowrap">
                          {formatRelativeTime(log.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {/* TAB 5: USERS & ROLES (ADMIN ONLY) */}
            {tab === 'users' && isAdmin && (
              <div className="glass-obsidian rounded-3xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#E2C792]" />
                  <h2 className="font-display font-bold text-base text-white">
                    Campus Member Directory &amp; Role Permissions
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white/[0.04] border-b border-white/10 text-xs font-semibold text-slate-300">
                        <th className="py-3.5 px-4">Member</th>
                        <th className="py-3.5 px-4">Email</th>
                        <th className="py-3.5 px-4">Student ID &amp; Dept</th>
                        <th className="py-3.5 px-4">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-xs">
                      {members.map((member) => (
                        <tr key={member.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-3 px-4 font-semibold text-white">{member.full_name}</td>
                          <td className="py-3 px-4 text-slate-300">{member.college_email}</td>
                          <td className="py-3 px-4 text-slate-400">
                            {member.student_id} · {member.department}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Role for ${member.full_name}`}
                              value={member.role}
                              disabled={member.id === user?.id}
                              onChange={(e) =>
                                handleRoleUpdate(member, e.target.value as UserRole)
                              }
                              className="px-2.5 py-1 rounded-lg input-obsidian text-xs disabled:opacity-60"
                            >
                              <option value="student">student</option>
                              <option value="staff">staff</option>
                              <option value="admin">admin</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
};
