import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  FilePlus2,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { CampusBackpackScene } from '../components/three/CampusBackpackScene';
import { AmbientHorizonCanvas } from '../components/three/AmbientHorizonCanvas';
import {
  AnimatedCounter,
  PremiumLinkButton,
  RevealSection,
  StaggerGrid,
  StaggerItem,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { itemService } from '../services/itemService';
import { DashboardStats } from '../types/models';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const { scrollY } = useScroll();
  const heroVisualY = useTransform(scrollY, [0, 520], [0, -28]);

  useEffect(() => {
    itemService.getDashboardStats().then(setStats).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#07090F] obsidian-grid-bg text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Subtle Ambient Horizon Backdrop */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <AmbientHorizonCanvas density={48} className="opacity-80" />
      </div>

      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#080B13]/85 backdrop-blur-xl border-b border-white/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3 sm:gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo variant="light-header" showTagline={false} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#how-it-works" className="hover:text-[#E2C792] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/browse" className="hover:text-[#E2C792] transition-colors whitespace-nowrap shrink-0">
              Browse Items
            </Link>
            <a href="#safety" className="hover:text-[#E2C792] transition-colors whitespace-nowrap shrink-0">
              Safety &amp; Privacy
            </a>
            <a href="#stories" className="hover:text-[#E2C792] transition-colors whitespace-nowrap shrink-0">
              Community
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PremiumLinkButton
              to={user ? '/dashboard' : '/auth'}
              variant="primary"
              iconRight={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              className="px-3.5 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0"
            >
              {user ? (
                <>
                  <span className="sm:hidden">Dashboard</span>
                  <span className="hidden sm:inline">Open Dashboard</span>
                </>
              ) : (
                'Get Started'
              )}
            </PremiumLinkButton>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 pt-10 pb-16 lg:pt-14 lg:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#E2C792]">
              <span>Find · Return · Reconnect</span>
            </div>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[3.6rem] leading-[1.06] tracking-tight text-white text-balance">
              Lost Something?{' '}
              <span className="bg-gradient-to-r from-[#E2C792] via-[#F3D8A4] to-indigo-300 bg-clip-text text-transparent">
                Let&apos;s Find It.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Your campus-powered platform to report, discover and recover lost belongings —
              built with privacy-first claim verification and verified help-desk handovers.
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PremiumLinkButton
                to={user ? '/dashboard' : '/auth'}
                variant="primary"
                iconRight={<ArrowRight className="w-4 h-4" />}
                className="px-6 py-3 text-sm whitespace-nowrap shrink-0"
              >
                Get Started
              </PremiumLinkButton>

              <PremiumLinkButton
                to="/browse"
                variant="secondary"
                iconLeft={<Search className="w-4 h-4 text-[#E2C792]" />}
                className="px-5 py-3 text-sm whitespace-nowrap shrink-0"
              >
                Browse Items
              </PremiumLinkButton>

              <Link
                to="/report?type=lost"
                className="px-5 py-3 rounded-xl text-sm font-semibold bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 hover:border-indigo-400/35 transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-4 h-4 text-indigo-300" />
                Report Lost Item
              </Link>
            </div>

            {/* 3 Core Highlights (3D Tilt Cards) */}
            <StaggerGrid className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-4">
              <StaggerItem>
                <Tilt3DCard maxTilt={5} className="rounded-2xl p-4 h-full">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center mb-2.5">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h2 className="font-display font-bold text-sm text-white">Safe &amp; Secure</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Your privacy first — zero public emails or phone numbers.
                  </p>
                </Tilt3DCard>
              </StaggerItem>

              <StaggerItem>
                <Tilt3DCard maxTilt={5} className="rounded-2xl p-4 h-full">
                  <div className="w-9 h-9 rounded-xl bg-[#E2C792]/15 border border-[#E2C792]/25 text-[#E2C792] flex items-center justify-center mb-2.5">
                    <Zap className="w-5 h-5" />
                  </div>
                  <h2 className="font-display font-bold text-sm text-white">Quick Process</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Report &amp; claim easily with smart matching alerts.
                  </p>
                </Tilt3DCard>
              </StaggerItem>

              <StaggerItem>
                <Tilt3DCard maxTilt={5} className="rounded-2xl p-4 h-full">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 flex items-center justify-center mb-2.5">
                    <Users className="w-5 h-5" />
                  </div>
                  <h2 className="font-display font-bold text-sm text-white">Campus Community</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Students and help-desk staff working together.
                  </p>
                </Tilt3DCard>
              </StaggerItem>
            </StaggerGrid>
          </div>

          {/* Interactive 3D Stage */}
          <motion.div style={{ y: heroVisualY }} className="lg:col-span-6">
            <div className="relative h-[380px] sm:h-[460px] rounded-3xl overflow-hidden bg-gradient-to-br from-[#0A0F1D] via-[#13192D] to-[#1A1B3A] border border-white/12 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.85),0_0_48px_-16px_rgba(99,102,241,0.28)]">
              <CampusBackpackScene variant="hero" showControls={true} />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 pr-36 bg-gradient-to-t from-[#07090F]/95 via-[#07090F]/45 to-transparent flex items-center justify-between text-xs text-slate-300">
                <span className="font-medium text-white">Interactive 3D Campus Recovery Hub</span>
                <span className="hidden sm:inline text-[#E2C792] font-mono text-[11px]">
                  Hover artifacts to inspect
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Live Statistics Strip */}
      <section className="relative z-10 py-10 border-y border-white/8 bg-[#0A0E17]/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <Tilt3DCard maxTilt={4} className="p-5 rounded-2xl">
            <div className="text-xs font-medium text-slate-400">Total Portal Reports</div>
            <div className="font-display font-extrabold text-3xl text-white mt-1.5 tabular-nums">
              <AnimatedCounter value={stats?.total_items ?? 14} />
            </div>
            <div className="text-xs text-slate-400 mt-1">Active &amp; archived campus items</div>
          </Tilt3DCard>

          <Tilt3DCard maxTilt={4} className="p-5 rounded-2xl">
            <div className="text-xs font-medium text-emerald-300">Found Items Logged</div>
            <div className="font-display font-extrabold text-3xl text-emerald-300 mt-1.5 tabular-nums">
              <AnimatedCounter value={stats?.found_items ?? 10} />
            </div>
            <div className="text-xs text-slate-400 mt-1">Ready for verified claiming</div>
          </Tilt3DCard>

          <Tilt3DCard maxTilt={4} className="p-5 rounded-2xl">
            <div className="text-xs font-medium text-[#E2C792]">Verified Handovers</div>
            <div className="font-display font-extrabold text-3xl text-[#E2C792] mt-1.5 tabular-nums">
              <AnimatedCounter value={stats?.completed_handovers_total ?? 1} />
            </div>
            <div className="text-xs text-slate-400 mt-1">Confirmed with one-time codes</div>
          </Tilt3DCard>

          <Tilt3DCard maxTilt={4} className="p-5 rounded-2xl">
            <div className="text-xs font-medium text-indigo-300">Public Contact Exposure</div>
            <div className="font-display font-extrabold text-3xl text-white mt-1.5 tabular-nums">
              <AnimatedCounter value={0} suffix="%" />
            </div>
            <div className="text-xs text-slate-400 mt-1">Student emails &amp; IDs stay hidden</div>
          </Tilt3DCard>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="relative z-10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealSection className="max-w-2xl mb-10">
            <h2 className="font-display font-bold text-3xl text-white text-balance">
              How Verified Recovery Works
            </h2>
            <p className="text-slate-400 mt-2">
              A structured four-step workflow designed to return belongings quickly without exposing
              private student contact details.
            </p>
          </RevealSection>

          <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                step: '01. Report Item',
                title: 'Log lost or found details',
                body: 'Select category, campus location, date, and optional photos using the guided 4-step wizard.',
              },
              {
                step: '02. Smart Matching',
                title: 'Discover matching records',
                body: 'Automatic matching compares category, location, and keywords across active reports.',
              },
              {
                step: '03. Private Claim',
                title: 'Submit confidential proof',
                body: 'Describe hidden identifiers visible only to authorized Campus Help-Desk reviewers.',
              },
              {
                step: '04. Handover Code',
                title: 'Collect with one-time code',
                body: 'Approved claims receive a unique CLF code verified in person at the Help-Desk.',
              },
            ].map((item) => (
              <StaggerItem key={item.step}>
                <Tilt3DCard maxTilt={6} className="rounded-2xl p-6 h-full">
                  <div className="text-xs font-mono font-semibold text-[#E2C792] mb-2">
                    {item.step}
                  </div>
                  <h3 className="font-display font-bold text-lg text-white">{item.title}</h3>
                  <p className="text-sm text-slate-400 mt-2 leading-relaxed">{item.body}</p>
                </Tilt3DCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </div>
      </section>

      {/* Safety & Privacy Architecture */}
      <section id="safety" className="relative z-10 py-16 bg-[#0B0F1A]/90 border-y border-white/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <RevealSection className="lg:col-span-7 space-y-5">
            <h2 className="font-display font-bold text-3xl text-white text-balance">
              Built for Campus Privacy from the Ground Up
            </h2>
            <p className="text-slate-300 leading-relaxed">
              Unlike open social media groups or bulletin boards, the Campus Lost &amp; Found Portal
              separates public discovery from private ownership verification.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Tilt3DCard maxTilt={5} className="rounded-2xl p-5">
                <EyeOff className="w-5 h-5 text-[#E2C792] mb-2.5" />
                <h3 className="font-display font-semibold text-sm text-white">
                  Hidden Contact Details
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Reporter emails, phone numbers, and student IDs are never rendered in public
                  listings.
                </p>
              </Tilt3DCard>
              <Tilt3DCard maxTilt={5} className="rounded-2xl p-5">
                <Lock className="w-5 h-5 text-indigo-300 mb-2.5" />
                <h3 className="font-display font-semibold text-sm text-white">
                  Staff-Only Proof Review
                </h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  Claim proofs are restricted to Help-Desk staff and administrators for fair
                  verification.
                </p>
              </Tilt3DCard>
            </div>
          </RevealSection>

          <RevealSection delay={0.1} className="lg:col-span-5">
            <Tilt3DCard maxTilt={4} className="rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E2C792]/15 border border-[#E2C792]/30 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-[#E2C792]" />
                </div>
                <div>
                  <div className="font-display font-bold text-base text-white">
                    One-Time Handover Protocol
                  </div>
                  <div className="text-xs text-slate-400">End-to-end accountability</div>
                </div>
              </div>
              <ul className="space-y-3 text-sm text-slate-200">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Claimant submits private identifying proof</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Help-desk staff verifies proof against physical item</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>System issues one-time handover code (e.g., CLF-4829)</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Staff confirms handover &amp; closes item as Returned</span>
                </li>
              </ul>
            </Tilt3DCard>
          </RevealSection>
        </div>
      </section>

      {/* Testimonials (Demo Content Clearly Labeled) */}
      <section id="stories" className="relative z-10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display font-bold text-3xl text-white">
                Campus Recovery Stories
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Sample testimonials illustrating student and staff workflows (Demo Content).
              </p>
            </div>
            <span className="text-xs font-medium text-[#E2C792] bg-[#E2C792]/10 border border-[#E2C792]/25 px-3 py-1 rounded-md">
              Demo Showcase Data
            </span>
          </div>

          <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                quote:
                  'I left my scientific calculator and pencil pouch in the Library before midterms. Filtering Found Stationery at Library surfaced it in under a minute.',
                name: 'Ananya Verma (Demo Profile)',
                role: 'B.Tech CSE · 3rd Year',
              },
              {
                quote:
                  'Reviewing private proof without sharing phone numbers keeps handovers fair and eliminates spam messages at the Help-Desk.',
                name: 'Priya Nair (Demo Profile)',
                role: 'Campus Help-Desk Coordinator',
              },
              {
                quote:
                  'Getting a one-time CLF handover code notification right when my backpack claim was approved made pickup effortless.',
                name: 'Rohan Mehta (Demo Profile)',
                role: 'M.Sc. Physics · 1st Year',
              },
            ].map((story) => (
              <StaggerItem key={story.name}>
                <Tilt3DCard maxTilt={5} className="rounded-2xl p-6 h-full">
                  <blockquote className="h-full flex flex-col justify-between">
                    <p className="text-sm text-slate-300 leading-relaxed">
                      &ldquo;{story.quote}&rdquo;
                    </p>
                    <footer className="mt-5 pt-4 border-t border-white/8">
                      <div className="font-display font-bold text-sm text-white">{story.name}</div>
                      <div className="text-xs text-slate-400">{story.role}</div>
                    </footer>
                  </blockquote>
                </Tilt3DCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 mt-auto border-t border-white/8 bg-[#080B13] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2 font-medium text-white">
            <span>Campus Lost &amp; Found Portal</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#E2C792]">Find · Return · Reconnect</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/browse" className="hover:text-[#E2C792] transition-colors">
              Browse Items
            </Link>
            <Link to="/report" className="hover:text-[#E2C792] transition-colors">
              Report Item
            </Link>
            <Link to="/auth" className="hover:text-[#E2C792] transition-colors">
              Portal Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
