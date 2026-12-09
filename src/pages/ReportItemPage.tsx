import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  MapPin,
  PackageCheck,
  Search,
  ShieldAlert,
  Trash2,
  Wand2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  ItemType,
  PublicItem,
} from '../types/models';
import { itemService } from '../services/itemService';
import { aiService } from '../services/aiService';
import { validateImageFile } from '../utils/itemLogic';
import {
  PremiumButton,
  PremiumLinkButton,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';

const step2Schema = z.object({
  title: z.string().min(3, 'Item name must be at least 3 characters.').max(100),
  category: z.string().min(1, 'Please select a category.'),
  location: z.string().min(1, 'Please select a campus location.'),
  date_event: z.string().min(1, 'Please select the date lost or found.'),
  description: z
    .string()
    .min(12, 'Please provide at least 12 characters describing color, brand, or visible traits.')
    .max(600),
  distinguishing_note: z.string().max(240).optional(),
});

type Step2Values = z.infer<typeof step2Schema>;

interface UploadedPhoto {
  id: string;
  name: string;
  dataUrl: string;
  file: File;
}

export const ReportItemPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialType = searchParams.get('type') === 'found' ? 'found' : 'lost';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [reportType, setReportType] = useState<ItemType>(initialType);
  const [categories, setCategories] = useState<string[]>([...ITEM_CATEGORIES]);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [aiHelping, setAiHelping] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdItem, setCreatedItem] = useState<PublicItem | null>(null);

  useEffect(() => {
    itemService.listCategories().then(setCategories).catch(() => {});
  }, []);

  const form = useForm<Step2Values>({
    resolver: zodResolver(step2Schema),
    defaultValues: {
      title: searchParams.get('title') || '',
      category: ITEM_CATEGORIES[0],
      location: CAMPUS_LOCATIONS[0],
      date_event: new Date().toISOString().slice(0, 10),
      description: '',
      distinguishing_note: '',
    },
  });

  const handleAiImprove = async () => {
    const rawText = form.getValues('description') || form.getValues('title');
    if (!rawText.trim()) {
      form.setError('description', {
        message: 'Enter a short note first so the AI assistant can help refine it.',
      });
      return;
    }
    setAiHelping(true);
    try {
      const suggestion = await aiService.describeItem(rawText, reportType);
      if (!form.getValues('title').trim()) {
        form.setValue('title', suggestion.improved_title, { shouldValidate: true });
      }
      form.setValue('description', suggestion.improved_description, { shouldValidate: true });
      form.setValue('category', suggestion.suggested_category, { shouldValidate: true });
      form.setValue('location', suggestion.suggested_location, { shouldValidate: true });
    } finally {
      setAiHelping(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (photos.length + files.length > 4) {
      setPhotoError('You can attach up to 4 photos per report.');
      return;
    }

    for (const file of files) {
      const check = validateImageFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (!check.valid) {
        setPhotoError(check.error || 'Invalid file.');
        return;
      }
    }

    const readPromises = files.map(
      (file) =>
        new Promise<UploadedPhoto>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve({
              id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              name: file.name,
              dataUrl: String(reader.result || ''),
              file,
            });
          reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
          reader.readAsDataURL(file);
        })
    );

    try {
      const loaded = await Promise.all(readPromises);
      setPhotos((prev) => [...prev, ...loaded]);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    }
    e.target.value = '';
  };

  const handleNextFromStep2 = async () => {
    const valid = await form.trigger();
    if (valid) {
      setStep(3);
    }
  };

  const handleFinalSubmit = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const values = form.getValues();
      const created = await itemService.createItem(
        {
          type: reportType,
          title: values.title,
          category: values.category,
          location: values.location,
          date_event: values.date_event,
          description: values.description,
          distinguishing_note: values.distinguishing_note,
        },
        photos.map((p) => p.file)
      );
      setCreatedItem(created);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const values = form.watch();

  if (createdItem) {
    return (
      <AppShell>
        <div className="max-w-2xl mx-auto glass-obsidian rounded-3xl p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-white">
            Report Published Safely
          </h1>
          <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
            Your {createdItem.type} item report{' '}
            <span className="font-semibold text-white">&ldquo;{createdItem.title}&rdquo;</span> at{' '}
            <span className="font-semibold text-[#E2C792]">{createdItem.location}</span> is now
            live. Private contact details remain hidden from public listings.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <PremiumLinkButton
              to={`/items/${createdItem.id}`}
              variant="primary"
              iconRight={<ArrowRight className="w-4 h-4" />}
              className="px-5 py-2.5 text-sm"
            >
              View Item Listing
            </PremiumLinkButton>
            <PremiumLinkButton to="/browse" variant="secondary" className="px-5 py-2.5 text-sm">
              Browse All Items
            </PremiumLinkButton>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
            Report a Campus Item
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Help reconnect lost belongings safely without sharing personal contact details publicly.
          </p>
        </div>

        {/* Step Progress Bar */}
        <nav aria-label="Report wizard progress" className="glass-obsidian rounded-2xl p-3">
          <ol className="grid grid-cols-4 gap-2">
            {[
              { num: 1, label: 'Type' },
              { num: 2, label: 'Details' },
              { num: 3, label: 'Photos' },
              { num: 4, label: 'Review' },
            ].map((s) => {
              const active = step === s.num;
              const completed = step > s.num;
              return (
                <li
                  key={s.num}
                  className={`relative flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'text-white'
                      : completed
                        ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-400/25'
                        : 'bg-white/[0.03] text-slate-400 border border-white/6'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="report-step-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 border border-[#E2C792]/35 shadow-md"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 tabular-nums">{s.num}.</span>
                  <span className="relative z-10 truncate">{s.label}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Step Card */}
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="glass-obsidian rounded-3xl p-6 sm:p-8"
        >
          {/* STEP 1: TYPE */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-bold text-xl text-white">
                  Step 1: What are you reporting?
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Choose whether you lost an item or found someone else&apos;s belonging on campus.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Tilt3DCard
                  maxTilt={5}
                  className={`rounded-2xl transition-all ${
                    reportType === 'lost'
                      ? 'ring-2 ring-indigo-400 border-indigo-400/50 bg-indigo-500/12'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setReportType('lost')}
                    className="w-full h-full p-6 text-left cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white border border-indigo-300/30 flex items-center justify-center mb-3 shadow-md">
                      <Search className="w-5 h-5" />
                    </div>
                    <div className="font-display font-bold text-base text-white">Lost Item</div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      I misplaced my belonging on campus and want alerts if someone turns it in.
                    </p>
                  </button>
                </Tilt3DCard>

                <Tilt3DCard
                  maxTilt={5}
                  className={`rounded-2xl transition-all ${
                    reportType === 'found'
                      ? 'ring-2 ring-emerald-400 border-emerald-400/50 bg-emerald-500/12'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setReportType('found')}
                    className="w-full h-full p-6 text-left cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-xl bg-emerald-500 text-slate-950 border border-emerald-300/40 flex items-center justify-center mb-3 shadow-md">
                      <PackageCheck className="w-5 h-5" />
                    </div>
                    <div className="font-display font-bold text-base text-white">Found Item</div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      I found an unattended belonging and want its verified owner to claim it
                      safely.
                    </p>
                  </button>
                </Tilt3DCard>
              </div>

              <div className="flex items-center justify-between pt-2">
                <PremiumLinkButton to="/dashboard" variant="secondary" className="px-4 py-2.5 text-xs">
                  Cancel
                </PremiumLinkButton>
                <PremiumButton
                  type="button"
                  variant="primary"
                  onClick={() => setStep(2)}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="px-6 py-2.5 text-sm"
                >
                  Continue
                </PremiumButton>
              </div>
            </div>
          )}

          {/* STEP 2: DETAILS */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-xl text-white">
                    Step 2: Item Information
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Provide clear public details without exposing phone numbers or ID numbers.
                  </p>
                </div>
                <PremiumButton
                  type="button"
                  variant="secondary"
                  loading={aiHelping}
                  onClick={handleAiImprove}
                  iconLeft={<Wand2 className="w-3.5 h-3.5 text-[#E2C792]" />}
                  className="px-3.5 py-2 text-xs"
                >
                  {aiHelping ? 'Refining...' : 'AI Suggest & Refine'}
                </PremiumButton>
              </div>

              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 flex items-start gap-2.5 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Privacy rule: Never enter your phone number, personal email, or student ID in
                  public item descriptions.
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="report-title"
                    className="block text-xs font-semibold text-slate-200 mb-1.5"
                  >
                    Item Name *
                  </label>
                  <input
                    id="report-title"
                    type="text"
                    placeholder="e.g., Blue Spiral Lecture Notebook"
                    {...form.register('title')}
                    className="w-full px-3.5 py-2.5 rounded-xl input-obsidian text-sm"
                  />
                  {form.formState.errors.title && (
                    <p className="text-xs text-rose-400 mt-1">
                      {form.formState.errors.title.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="report-category"
                      className="block text-xs font-semibold text-slate-200 mb-1.5"
                    >
                      Category *
                    </label>
                    <select
                      id="report-category"
                      {...form.register('category')}
                      className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="report-location"
                      className="block text-xs font-semibold text-slate-200 mb-1.5"
                    >
                      Campus Location *
                    </label>
                    <select
                      id="report-location"
                      {...form.register('location')}
                      className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
                    >
                      {CAMPUS_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="report-date"
                      className="block text-xs font-semibold text-slate-200 mb-1.5"
                    >
                      Date {reportType === 'found' ? 'Found' : 'Lost'} *
                    </label>
                    <input
                      id="report-date"
                      type="date"
                      {...form.register('date_event')}
                      className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
                    />
                    {form.formState.errors.date_event && (
                      <p className="text-xs text-rose-400 mt-1">
                        {form.formState.errors.date_event.message}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="report-description"
                    className="block text-xs font-semibold text-slate-200 mb-1.5"
                  >
                    Public Description *
                  </label>
                  <textarea
                    id="report-description"
                    rows={4}
                    placeholder="Describe color, brand, size, and general spot where it was lost or found..."
                    {...form.register('description')}
                    className="w-full px-3.5 py-2.5 rounded-xl input-obsidian text-sm"
                  />
                  {form.formState.errors.description && (
                    <p className="text-xs text-rose-400 mt-1">
                      {form.formState.errors.description.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="report-note"
                    className="block text-xs font-semibold text-slate-200 mb-1.5"
                  >
                    Optional Identifying Hint (Keep specific secrets private for claim proof)
                  </label>
                  <input
                    id="report-note"
                    type="text"
                    placeholder="e.g., Dropped near the 2nd floor east staircase"
                    {...form.register('distinguishing_note')}
                    className="w-full px-3.5 py-2.5 rounded-xl input-obsidian text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3">
                <PremiumButton
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(1)}
                  iconLeft={<ArrowLeft className="w-4 h-4" />}
                  className="px-4 py-2.5 text-xs"
                >
                  Back
                </PremiumButton>
                <PremiumButton
                  type="button"
                  variant="primary"
                  onClick={handleNextFromStep2}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="px-6 py-2.5 text-sm"
                >
                  Continue to Photos
                </PremiumButton>
              </div>
            </div>
          )}

          {/* STEP 3: PHOTOS */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-xl text-white">
                  Step 3: Upload Photos (Optional)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Add up to 4 clear photos (JPG, PNG, or WEBP, max 5 MB each). Avoid showing visible
                  ID cards or sensitive stickers.
                </p>
              </div>

              {photoError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{photoError}</span>
                </div>
              )}

              <label
                htmlFor="photo-upload-input"
                className="block rounded-2xl border-2 border-dashed border-indigo-400/30 bg-white/[0.03] hover:bg-indigo-500/10 hover:border-[#E2C792]/45 p-8 text-center cursor-pointer transition-all"
              >
                <ImagePlus className="w-8 h-8 text-[#E2C792] mx-auto mb-2" />
                <div className="text-sm font-semibold text-white">Click to select item photos</div>
                <div className="text-xs text-slate-400 mt-1">
                  PNG, JPG, WEBP up to 5 MB each ({photos.length}/4 uploaded)
                </div>
                <input
                  id="photo-upload-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative group rounded-xl overflow-hidden border border-white/12 h-28 bg-[#0B101C]"
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                        aria-label={`Remove ${photo.name}`}
                        className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/75 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-3">
                <PremiumButton
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(2)}
                  iconLeft={<ArrowLeft className="w-4 h-4" />}
                  className="px-4 py-2.5 text-xs"
                >
                  Back
                </PremiumButton>
                <PremiumButton
                  type="button"
                  variant="primary"
                  onClick={() => setStep(4)}
                  iconRight={<ArrowRight className="w-4 h-4" />}
                  className="px-6 py-2.5 text-sm"
                >
                  Review Report
                </PremiumButton>
              </div>
            </div>
          )}

          {/* STEP 4: REVIEW & SUBMIT */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-xl text-white">
                  Step 4: Review &amp; Submit
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Verify that your item information is accurate and free of private contact info.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-500/12 border border-rose-400/30 text-xs text-rose-200"
                >
                  {submitError}
                </div>
              )}

              <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/80 text-white uppercase">
                    {reportType} Item
                  </span>
                  <span className="text-xs text-slate-400">Event Date: {values.date_event}</span>
                </div>
                <h3 className="font-display font-bold text-lg text-white">{values.title}</h3>
                <div className="text-xs text-slate-300 flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#E2C792]" />
                  <span>
                    {values.location} · {values.category}
                  </span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{values.description}</p>
                {values.distinguishing_note && (
                  <p className="text-xs text-slate-400">Hint: {values.distinguishing_note}</p>
                )}
                {photos.length > 0 && (
                  <div className="flex gap-2 pt-2">
                    {photos.map((p) => (
                      <img
                        key={p.id}
                        src={p.dataUrl}
                        alt={p.name}
                        className="w-16 h-16 rounded-lg object-cover border border-white/12"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3">
                <div className="flex items-center gap-2">
                  <PremiumButton
                    type="button"
                    variant="secondary"
                    onClick={() => setStep(3)}
                    iconLeft={<ArrowLeft className="w-4 h-4" />}
                    className="px-4 py-2.5 text-xs"
                  >
                    Back
                  </PremiumButton>
                  <Link
                    to="/dashboard"
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                  >
                    Cancel
                  </Link>
                </div>

                <PremiumButton
                  type="button"
                  variant="primary"
                  loading={submitting}
                  onClick={handleFinalSubmit}
                  iconRight={<CheckCircle2 className="w-4 h-4" />}
                  className="px-6 py-2.5 text-sm"
                >
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </PremiumButton>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AppShell>
  );
};
