import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  MapPin,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { firebasePortalService } from '../services/firebasePortalService';
import { itemService } from '../services/itemService';
import { DashboardStats, PublicItem } from '../types/models';
import { CampusBackpackScene } from '../components/three/CampusBackpackScene';
import { ItemThumbnail } from '../components/ui/ItemThumbnail';
import { ItemTypeBadge } from '../components/ui/StatusBadge';
import {
  AnimatedCounter,
  PremiumButton,
  PremiumLinkButton,
  StaggerGrid,
  StaggerItem,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';

export const DashboardPage: React.FC = () => {
  const { user, isFirebase } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentItems, setRecentItems] = useState<PublicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedStats, items] = await Promise.all([
        itemService.getDashboardStats(),
        itemService.listItems({ sort: 'newest' }),
      ]);
      setStats(loadedStats);
      setRecentItems(items.slice(0, 6));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isFirebase]);

  const firstName = user?.full_name ? user.full_name.split(' ')[0] : 'Student';
  const isStaffOrAdmin = user?.role === 'staff' || user?.role === 'admin';

  const statCards = [
    {
      label: 'Total Items',
      value: stats?.total_items ?? 0,
      subtext: 'Reported across campus',
      icon: Package,
      iconBg: 'bg-indigo-500/15 border border-indigo-400/25 text-indigo-300',
      sparkColor: '#818CF8',
    },
    {
      label: 'Found Items',
      value: stats?.found_items ?? 0,
      subtext: 'Awaiting owner verification',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-500/15 border border-emerald-400/25 text-emerald-300',
      sparkColor: '#34D399',
    },
    {
      label: 'Lost Items',
      value: stats?.lost_items ?? 0,
      subtext: 'Actively searching',
      icon: AlertCircle,
      iconBg: 'bg-amber-500/15 border border-amber-400/25 text-amber-300',
      sparkColor: '#FBBF24',
    },
    {
      label: 'My Active Claims',
      value: stats?.my_active_claims ?? 0,
      subtext: 'Pending or approved',
      icon: ClipboardCheck,
      iconBg: 'bg-[#E2C792]/15 border border-[#E2C792]/30 text-[#E2C792]',
      sparkColor: '#E2C792',
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Hero Welcome Banner */}
        <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#0B101E] via-[#141A33] to-[#1D2246] border border-white/10 text-white shadow-[0_28px_70px_-20px_rgba(0,0,0,0.85)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-6 sm:p-8">
            <div className="lg:col-span-7 space-y-4 z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/6 border border-[#E2C792]/25 text-xs font-medium text-[#E2C792]">
                <Sparkles className="w-3.5 h-3.5" />
                Campus Lost &amp; Found Portal
              </div>
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-balance">
                Welcome back, {firstName}!
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed">
                Find what you&apos;re looking for or help someone get their belongings back.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PremiumLinkButton
                  to="/browse"
                  variant="primary"
                  iconLeft={<Search className="w-4 h-4" />}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="px-5 py-2.5 text-sm whitespace-nowrap"
                >
                  Browse Items
                </PremiumLinkButton>
                <PremiumLinkButton
                  to="/report"
                  variant="secondary"
                  iconLeft={<Plus className="w-4 h-4 text-[#E2C792]" />}
                  className="px-5 py-2.5 text-sm whitespace-nowrap"
                >
                  Report Item
                </PremiumLinkButton>
              </div>
            </div>

            <div className="lg:col-span-5 h-[210px] sm:h-[240px]">
              <CampusBackpackScene variant="banner" showControls={false} />
            </div>
          </div>
        </section>

        {/* 4 Live Statistics Cards */}
        <section
          aria-label="Dashboard statistics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Tilt3DCard key={card.label} maxTilt={5} className="rounded-2xl p-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-display font-extrabold text-2xl text-white tabular-nums leading-none">
                        {loading ? '—' : <AnimatedCounter value={card.value} />}
                      </div>
                      <div className="text-xs font-semibold text-slate-200 mt-1.5">{card.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{card.subtext}</div>
                    </div>
                  </div>
                  <svg
                    width="56"
                    height="28"
                    viewBox="0 0 56 28"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0 opacity-85"
                  >
                    <path
                      d="M2 22 C10 18, 14 24, 22 14 C30 6, 36 18, 44 10 L54 4"
                      stroke={card.sparkColor}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </Tilt3DCard>
            );
          })}
        </section>

        {/* Main 2-Column Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Recently Reported Items (Left 8 cols) */}
          <section className="lg:col-span-8 glass-obsidian rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display font-bold text-lg text-white">
                  Recently Reported Items
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Latest campus reports with private contact details protected
                </p>
              </div>
              <Link
                to="/browse"
                className="text-xs font-semibold text-[#E2C792] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-2xl bg-rose-500/12 border border-rose-400/30 p-5 text-xs font-medium text-rose-200"
              >
                {error}
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-64 rounded-2xl bg-white/[0.04] border border-white/8 animate-pulse"
                  />
                ))}
              </div>
            ) : recentItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  No campus items reported in Firestore yet
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Report a lost or found item, or load starter campus listings into your Firestore
                  database.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {isFirebase && (
                    <PremiumButton
                      type="button"
                      variant="secondary"
                      loading={seeding}
                      onClick={async () => {
                        setSeeding(true);
                        setError(null);
                        try {
                          await firebasePortalService.seedInitialCampusItems();
                          await loadDashboard();
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to load sample campus items.'
                          );
                        } finally {
                          setSeeding(false);
                        }
                      }}
                      className="px-4 py-2 text-xs"
                    >
                      {seeding ? 'Loading Sample Items...' : 'Load Sample Campus Items'}
                    </PremiumButton>
                  )}
                  <PremiumLinkButton to="/report" variant="primary" className="px-4 py-2 text-xs">
                    + Report Item
                  </PremiumLinkButton>
                </div>
              </div>
            ) : (
              <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {recentItems.slice(0, 3).map((item) => (
                  <StaggerItem key={item.id}>
                    <Tilt3DCard maxTilt={5} className="group rounded-2xl overflow-hidden h-full">
                      <article className="flex flex-col h-full">
                        <div className="relative h-36 overflow-hidden bg-[#0B101C]">
                          <ItemThumbnail
                            src={item.photos[0]?.storage_path}
                            title={item.title}
                            category={item.category}
                          />
                          <div className="absolute top-2.5 right-2.5">
                            <ItemTypeBadge type={item.type} />
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <h3 className="font-display font-bold text-sm text-white line-clamp-1">
                              {item.title}
                            </h3>
                            <div className="text-xs text-slate-300 mt-1.5 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#E2C792] shrink-0" />
                              <span className="truncate">
                                {item.location} · {item.category}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {formatRelativeTime(item.created_at)}
                            </div>
                          </div>

                          <Link
                            to={`/items/${item.id}`}
                            className="btn-futuristic-secondary w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            View Details <ArrowRight className="w-3.5 h-3.5 text-[#E2C792]" />
                          </Link>
                        </div>
                      </article>
                    </Tilt3DCard>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            )}
          </section>

          {/* Right Column: Quick Actions + AI Assistant Card */}
          <div className="lg:col-span-4 space-y-5">
            <section className="glass-obsidian rounded-3xl p-5">
              <h2 className="font-display font-bold text-base text-white mb-4">Quick Actions</h2>
              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/report?type=lost"
                  className="p-3.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/20 hover:border-indigo-400/40 flex flex-col items-center text-center gap-2 transition-all hover:-translate-y-0.5"
                >
                  <FilePlus2 className="w-5 h-5 text-indigo-300" />
                  <span className="text-xs font-semibold text-slate-100">Report Lost Item</span>
                </Link>
                <Link
                  to="/report?type=found"
                  className="p-3.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/20 hover:border-emerald-400/40 flex flex-col items-center text-center gap-2 transition-all hover:-translate-y-0.5"
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                  <span className="text-xs font-semibold text-slate-100">Report Found Item</span>
                </Link>
                <Link
                  to="/browse"
                  className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 flex flex-col items-center text-center gap-2 transition-all hover:-translate-y-0.5"
                >
                  <Search className="w-5 h-5 text-slate-200" />
                  <span className="text-xs font-semibold text-slate-100">Browse Items</span>
                </Link>
                {isStaffOrAdmin ? (
                  <Link
                    to="/admin"
                    className="p-3.5 rounded-2xl bg-[#E2C792]/10 hover:bg-[#E2C792]/20 border border-[#E2C792]/25 hover:border-[#E2C792]/45 flex flex-col items-center text-center gap-2 transition-all hover:-translate-y-0.5"
                  >
                    <ShieldCheck className="w-5 h-5 text-[#E2C792]" />
                    <span className="text-xs font-semibold text-slate-100">Admin Panel</span>
                  </Link>
                ) : (
                  <Link
                    to="/claims"
                    className="p-3.5 rounded-2xl bg-[#E2C792]/10 hover:bg-[#E2C792]/20 border border-[#E2C792]/25 hover:border-[#E2C792]/45 flex flex-col items-center text-center gap-2 transition-all hover:-translate-y-0.5"
                  >
                    <ClipboardCheck className="w-5 h-5 text-[#E2C792]" />
                    <span className="text-xs font-semibold text-slate-100">My Claims</span>
                  </Link>
                )}
              </div>
            </section>

            {/* AI Assistant Card */}
            <Tilt3DCard
              maxTilt={5}
              className="rounded-3xl p-5 bg-gradient-to-br from-[#131932] via-[#1B2042] to-[#2B225E] border border-[#E2C792]/25"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-white/8 border border-[#E2C792]/30 flex items-center justify-center shrink-0">
                  <Bot className="w-6 h-6 text-[#E2C792]" />
                </div>
                <div className="flex-1">
                  <h2 className="font-display font-bold text-base text-white">AI Assistant</h2>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Need help describing your item or checking active portal matches?
                  </p>
                  <PremiumButton
                    type="button"
                    variant="primary"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-campus-ai'))}
                    iconRight={<ArrowRight className="w-3.5 h-3.5" />}
                    className="mt-3 px-4 py-2 rounded-full text-xs"
                  >
                    Ask AI
                  </PremiumButton>
                </div>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </div>
    </AppShell>
  );
};
