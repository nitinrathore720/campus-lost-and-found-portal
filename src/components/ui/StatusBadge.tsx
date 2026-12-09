import React from 'react';
import {
  CheckCircle2,
  Clock,
  HelpCircle,
  PackageCheck,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ClaimStatus, ItemStatus, ItemType } from '../../types/models';

export const ItemTypeBadge: React.FC<{ type: ItemType }> = ({ type }) => {
  if (type === 'found') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/90 text-slate-950 border border-emerald-300/40 shadow-[0_6px_16px_-4px_rgba(16,185,129,0.5)] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Found
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/90 text-white border border-indigo-300/35 shadow-[0_6px_16px_-4px_rgba(99,102,241,0.55)] whitespace-nowrap shrink-0">
      <Search className="w-3.5 h-3.5" aria-hidden="true" />
      Lost
    </span>
  );
};

export const ItemStatusBadge: React.FC<{ status: ItemStatus }> = ({ status }) => {
  const styles: Record<ItemStatus, { bg: string; label: string }> = {
    active: {
      bg: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
      label: 'Active',
    },
    matched: {
      bg: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30',
      label: 'Potential Match',
    },
    claimed: {
      bg: 'bg-amber-500/12 text-amber-200 border-amber-400/25',
      label: 'Claim Pending',
    },
    returned: {
      bg: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
      label: 'Returned',
    },
    closed: {
      bg: 'bg-slate-800/80 text-slate-300 border-slate-600/40',
      label: 'Closed',
    },
  };
  const cfg = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 ${cfg.bg}`}
    >
      {status === 'matched' && <Sparkles className="w-3 h-3" aria-hidden="true" />}
      {status === 'returned' && <PackageCheck className="w-3 h-3" aria-hidden="true" />}
      {cfg.label}
    </span>
  );
};

export const ClaimStatusBadge: React.FC<{ status: ClaimStatus }> = ({ status }) => {
  const config: Record<
    ClaimStatus,
    { classes: string; label: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    pending: {
      classes: 'bg-amber-500/12 text-amber-200 border-amber-400/25',
      label: 'Pending Review',
      Icon: Clock,
    },
    approved: {
      classes: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
      label: 'Approved · Code Ready',
      Icon: CheckCircle2,
    },
    rejected: {
      classes: 'bg-rose-500/12 text-rose-300 border-rose-400/25',
      label: 'Not Approved',
      Icon: XCircle,
    },
    completed: {
      classes: 'bg-[#E2C792]/15 text-[#F3D8A4] border-[#E2C792]/30',
      label: 'Handover Completed',
      Icon: PackageCheck,
    },
    withdrawn: {
      classes: 'bg-slate-800/80 text-slate-300 border-slate-600/40',
      label: 'Withdrawn',
      Icon: HelpCircle,
    },
  };

  const { classes, label, Icon } = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${classes}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {label}
    </span>
  );
};
