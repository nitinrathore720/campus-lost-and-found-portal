import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FileUp,
  Flag,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { itemService } from '../services/itemService';
import { claimService } from '../services/claimService';
import { PublicItem, SimilarItemMatch } from '../types/models';
import { ItemThumbnail } from '../components/ui/ItemThumbnail';
import { ItemStatusBadge, ItemTypeBadge } from '../components/ui/StatusBadge';
import {
  PremiumButton,
  PremiumLinkButton,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';
import { useAuth } from '../context/AuthContext';

const claimSchema = z.object({
  private_proof: z
    .string()
    .min(15, 'Please provide at least 15 characters of private identifying proof.')
    .max(800),
});

type ClaimFormValues = z.infer<typeof claimSchema>;

export const ItemDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [item, setItem] = useState<PublicItem | null>(null);
  const [similar, setSimilar] = useState<SimilarItemMatch[]>([]);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [claimOpen, setClaimOpen] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [supportingFile, setSupportingFile] = useState<{ name: string; file: File } | null>(null);
  const [claimSubmittedId, setClaimSubmittedId] = useState<string | null>(null);

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueReason, setIssueReason] = useState('Incorrect location tag');
  const [issueDetails, setIssueDetails] = useState('');
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issueSent, setIssueSent] = useState(false);

  const claimForm = useForm<ClaimFormValues>({
    resolver: zodResolver(claimSchema),
    defaultValues: { private_proof: '' },
  });

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSelectedPhotoIdx(0);

    itemService
      .getItemById(id)
      .then(async (loaded) => {
        if (!active) return;
        if (!loaded) {
          setError('Item record not found.');
          return;
        }
        setItem(loaded);
        const matches = await itemService.getSimilarItems(loaded, 3);
        if (active) setSimilar(matches);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load item.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const handleSupportingFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setClaimError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setClaimError('Supporting proof file must be under 4 MB.');
      return;
    }
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setClaimError('Supporting proof must be an image or PDF file.');
      return;
    }
    setSupportingFile({
      name: file.name,
      file,
    });
  };

  const onSubmitClaim = async (values: ClaimFormValues) => {
    if (!item) return;
    setClaimError(null);
    try {
      const created = await claimService.submitClaim(item.id, {
        private_proof: values.private_proof,
        supporting_file_name: supportingFile?.name,
        supporting_file: supportingFile?.file,
      });
      setClaimSubmittedId(created.id);
      claimForm.reset();
      setSupportingFile(null);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to submit claim.');
    }
  };

  const handleSubmitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || !issueDetails.trim()) return;
    setIssueError(null);
    try {
      await itemService.reportIssue(item.id, issueReason, issueDetails);
      setIssueSent(true);
      setIssueDetails('');
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-[#E2C792] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to results
          </button>
          <Link to="/browse" className="text-xs font-semibold text-[#E2C792] hover:underline">
            Browse All Items
          </Link>
        </div>

        {loading ? (
          <div className="h-96 rounded-3xl bg-white/[0.04] border border-white/8 animate-pulse" />
        ) : error || !item ? (
          <div className="glass-obsidian rounded-3xl p-10 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
            <h1 className="font-display font-bold text-lg text-white">
              {error || 'Item not found'}
            </h1>
            <PremiumLinkButton to="/browse" variant="primary" className="px-5 py-2.5 text-xs">
              Return to Browse Items
            </PremiumLinkButton>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Gallery */}
              <div className="lg:col-span-6 glass-obsidian rounded-3xl p-4 space-y-3">
                <div className="relative h-72 sm:h-96 rounded-2xl overflow-hidden bg-[#0B101C]">
                  <motion.div
                    key={selectedPhotoIdx}
                    initial={{ opacity: 0.5 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    className="w-full h-full"
                  >
                    <ItemThumbnail
                      src={item.photos[selectedPhotoIdx]?.storage_path}
                      title={item.title}
                      category={item.category}
                    />
                  </motion.div>
                  <div className="absolute top-3 left-3">
                    <ItemTypeBadge type={item.type} />
                  </div>
                </div>

                {item.photos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto">
                    {item.photos.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPhotoIdx(idx)}
                        className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          selectedPhotoIdx === idx
                            ? 'border-[#E2C792]'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <ItemThumbnail
                          src={p.storage_path}
                          title={`${item.title} thumbnail ${idx + 1}`}
                          category={item.category}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Details Card */}
              <div className="lg:col-span-6 glass-obsidian rounded-3xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#E2C792]">{item.category}</span>
                  <ItemStatusBadge status={item.status} />
                </div>

                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white text-balance">
                  {item.title}
                </h1>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300 bg-white/[0.03] p-4 rounded-2xl border border-white/8">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#E2C792] shrink-0" />
                    <span>
                      Location: <strong className="text-white">{item.location}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-300 shrink-0" />
                    <span>
                      Reported:{' '}
                      <strong className="text-white">{formatRelativeTime(item.created_at)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>
                      Reporter: <strong className="text-white">{item.reporter_label}</strong>{' '}
                      (Private identity &amp; contact details protected)
                    </span>
                  </div>
                </div>

                <div>
                  <h2 className="font-display font-bold text-sm text-white mb-1.5">Description</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.description}</p>
                  {item.distinguishing_note && (
                    <p className="text-xs text-slate-400 mt-2">
                      Location note: {item.distinguishing_note}
                    </p>
                  )}
                </div>

                <div className="rounded-2xl bg-indigo-500/8 border border-indigo-400/20 p-3.5 flex items-start gap-2.5 text-xs text-slate-300">
                  <Lock className="w-4 h-4 text-[#E2C792] shrink-0 mt-0.5" />
                  <span>
                    Zero-Exposure Policy: Reporter emails, phone numbers, and claim proofs never
                    appear on public item pages.
                  </span>
                </div>

                {/* Primary Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {item.type === 'found' &&
                    item.status !== 'returned' &&
                    item.status !== 'closed' && (
                      <PremiumButton
                        type="button"
                        variant="primary"
                        onClick={() => {
                          if (!user) {
                            navigate('/auth');
                            return;
                          }
                          setClaimSubmittedId(null);
                          setClaimError(null);
                          setClaimOpen(true);
                        }}
                        iconLeft={<ShieldCheck className="w-4 h-4" />}
                        className="flex-1 py-3 px-5 text-sm whitespace-nowrap"
                      >
                        Claim Item
                      </PremiumButton>
                    )}

                  {item.type === 'lost' && item.status !== 'returned' && (
                    <PremiumLinkButton
                      to={`/report?type=found&title=${encodeURIComponent(item.title)}`}
                      variant="primary"
                      iconRight={<ArrowRight className="w-4 h-4" />}
                      className="flex-1 py-3 px-5 text-sm whitespace-nowrap"
                    >
                      I Found This Item
                    </PremiumLinkButton>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        navigate('/auth');
                        return;
                      }
                      setIssueSent(false);
                      setIssueError(null);
                      setIssueOpen(true);
                    }}
                    className="btn-futuristic-secondary py-3 px-4 rounded-xl text-xs font-semibold text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report Issue
                  </button>
                </div>
              </div>
            </div>

            {/* Similar Matching Items */}
            <section className="glass-obsidian rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E2C792]" />
                <h2 className="font-display font-bold text-lg text-white">
                  Similar Matching Items
                </h2>
              </div>

              {similar.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No close matches found among currently active campus reports.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {similar.map(({ item: match, reasons }) => (
                    <Tilt3DCard key={match.id} maxTilt={5} className="rounded-2xl p-4">
                      <Link to={`/items/${match.id}`} className="flex gap-3.5 items-center group">
                        <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-[#0B101C]">
                          <ItemThumbnail
                            src={match.photos[0]?.storage_path}
                            title={match.title}
                            category={match.category}
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <ItemTypeBadge type={match.type} />
                          <h3 className="font-display font-bold text-sm text-white truncate">
                            {match.title}
                          </h3>
                          <div className="text-[11px] text-slate-400 truncate">
                            {match.location} · {reasons[0]}
                          </div>
                        </div>
                      </Link>
                    </Tilt3DCard>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Claim Verification Modal */}
      <AnimatePresence>
        {claimOpen && item && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="claim-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="glass-obsidian rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="claim-modal-title" className="font-display font-bold text-lg text-white">
                    Submit Private Claim Verification
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">{item.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setClaimOpen(false)}
                  aria-label="Close claim dialog"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {claimSubmittedId ? (
                <div className="space-y-4 py-2 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h3 className="font-display font-bold text-base text-white">
                    Claim Submitted for Verification
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Your private proof is queued for Campus Help-Desk review. Once approved, you
                    will receive a one-time handover code in{' '}
                    <strong className="text-[#E2C792]">My Claims</strong>.
                  </p>
                  <div className="flex gap-2 justify-center pt-1">
                    <PremiumButton
                      type="button"
                      variant="primary"
                      onClick={() => {
                        setClaimOpen(false);
                        navigate('/claims');
                      }}
                      className="px-5 py-2.5 text-xs"
                    >
                      Go to My Claims
                    </PremiumButton>
                    <PremiumButton
                      type="button"
                      variant="secondary"
                      onClick={() => setClaimOpen(false)}
                      className="px-4 py-2.5 text-xs"
                    >
                      Close
                    </PremiumButton>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={claimForm.handleSubmit(onSubmitClaim)}
                  className="space-y-4"
                  noValidate
                >
                  <div className="rounded-xl bg-indigo-500/10 border border-indigo-400/25 p-3 flex items-start gap-2.5 text-xs text-slate-200">
                    <Lock className="w-4 h-4 text-[#E2C792] shrink-0 mt-0.5" />
                    <span>
                      <strong>Confidential Proof:</strong> Only authorized Campus Help-Desk
                      reviewers can inspect your proof. It will never appear on public item
                      listings.
                    </span>
                  </div>

                  {claimError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200"
                    >
                      {claimError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="claim-proof"
                      className="block text-xs font-semibold text-slate-200 mb-1.5"
                    >
                      Private Identifying Proof *
                    </label>
                    <textarea
                      id="claim-proof"
                      rows={4}
                      placeholder="Describe hidden details only the owner knows (e.g., serial number, inner pocket contents, initials written inside, custom sticker)..."
                      {...claimForm.register('private_proof')}
                      className="w-full px-3.5 py-2.5 rounded-xl input-obsidian text-sm"
                    />
                    {claimForm.formState.errors.private_proof && (
                      <p className="text-xs text-rose-400 mt-1">
                        {claimForm.formState.errors.private_proof.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="claim-supporting-file"
                      className="block text-xs font-semibold text-slate-200 mb-1.5"
                    >
                      Optional Supporting Receipt / Photo
                    </label>
                    <label
                      htmlFor="claim-supporting-file"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] cursor-pointer text-xs text-slate-300"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <FileUp className="w-4 h-4 text-[#E2C792]" />
                        {supportingFile
                          ? supportingFile.name
                          : 'Attach purchase receipt or ownership photo'}
                      </span>
                      <input
                        id="claim-supporting-file"
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleSupportingFile}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <PremiumButton
                      type="button"
                      variant="secondary"
                      onClick={() => setClaimOpen(false)}
                      className="px-4 py-2.5 text-xs"
                    >
                      Cancel
                    </PremiumButton>
                    <PremiumButton
                      type="submit"
                      variant="primary"
                      loading={claimForm.formState.isSubmitting}
                      className="px-5 py-2.5 text-xs"
                    >
                      {claimForm.formState.isSubmitting ? 'Submitting...' : 'Submit Claim'}
                    </PremiumButton>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Issue Modal */}
      <AnimatePresence>
        {issueOpen && item && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="issue-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="glass-obsidian rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 id="issue-modal-title" className="font-display font-bold text-lg text-white">
                  Report Listing Issue
                </h2>
                <button
                  type="button"
                  onClick={() => setIssueOpen(false)}
                  aria-label="Close issue dialog"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {issueSent ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300">
                    Thank you. Your report has been forwarded to Campus Help-Desk moderators.
                  </p>
                  <PremiumButton
                    type="button"
                    variant="primary"
                    onClick={() => setIssueOpen(false)}
                    className="w-full py-2.5 text-xs"
                  >
                    Done
                  </PremiumButton>
                </div>
              ) : (
                <form onSubmit={handleSubmitIssue} className="space-y-3">
                  {issueError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200">
                      {issueError}
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="issue-reason"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Reason
                    </label>
                    <select
                      id="issue-reason"
                      value={issueReason}
                      onChange={(e) => setIssueReason(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-xs"
                    >
                      <option>Incorrect location tag</option>
                      <option>Duplicate listing</option>
                      <option>Contains private contact information</option>
                      <option>Suspicious or spam content</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="issue-details"
                      className="block text-xs font-semibold text-slate-200 mb-1"
                    >
                      Details
                    </label>
                    <textarea
                      id="issue-details"
                      required
                      rows={3}
                      value={issueDetails}
                      onChange={(e) => setIssueDetails(e.target.value)}
                      placeholder="Explain what should be corrected..."
                      className="w-full px-3 py-2 rounded-xl input-obsidian text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <PremiumButton
                      type="button"
                      variant="secondary"
                      onClick={() => setIssueOpen(false)}
                      className="px-4 py-2 text-xs"
                    >
                      Cancel
                    </PremiumButton>
                    <PremiumButton type="submit" variant="primary" className="px-4 py-2 text-xs">
                      Submit Report
                    </PremiumButton>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
};
