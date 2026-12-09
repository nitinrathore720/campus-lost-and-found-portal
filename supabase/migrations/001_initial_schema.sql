-- =============================================================================
-- Campus Lost & Found Portal — Initial PostgreSQL / Supabase Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PROFILES (linked 1:1 with auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  college_email TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL CHECK (char_length(department) BETWEEN 2 AND 120),
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'staff', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- -----------------------------------------------------------------------------
-- 2. ITEMS (lost & found reports — no private contact columns)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
  category TEXT NOT NULL CHECK (char_length(category) BETWEEN 2 AND 80),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 140),
  location TEXT NOT NULL CHECK (char_length(location) BETWEEN 2 AND 100),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 1500),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'matched', 'claimed', 'returned', 'closed')),
  date_event DATE,
  distinguishing_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_type_category_location ON public.items(type, category, location);
CREATE INDEX IF NOT EXISTS idx_items_status_created ON public.items(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_reporter_id ON public.items(reporter_id);

-- -----------------------------------------------------------------------------
-- 3. PHOTOS (metadata pointing to Supabase Storage object paths)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photos_item_id ON public.photos(item_id);

-- -----------------------------------------------------------------------------
-- 4. CLAIMS (private_proof isolated from public queries)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  private_proof TEXT NOT NULL CHECK (char_length(private_proof) BETWEEN 15 AND 1200),
  supporting_file_name TEXT,
  supporting_file_path TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'withdrawn')),
  reviewer_note TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claims_item_id ON public.claims(item_id);
CREATE INDEX IF NOT EXISTS idx_claims_claimant_id ON public.claims(claimant_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON public.claims(status);

-- Prevent duplicate active (pending/approved) claims by the same claimant on the same item
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_claim_per_user_item
  ON public.claims(item_id, claimant_id)
  WHERE status IN ('pending', 'approved');

-- -----------------------------------------------------------------------------
-- 5. HANDOVERS (hashed one-time verification code + expiry + audit trace)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  verification_code_hash TEXT NOT NULL,
  encrypted_code_token TEXT, -- AES-256-GCM encrypted for authorized pickup view; wiped on completion
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired', 'cancelled')),
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handovers_claim_id ON public.handovers(claim_id);
CREATE INDEX IF NOT EXISTS idx_handovers_status ON public.handovers(status);

-- -----------------------------------------------------------------------------
-- 6. NOTIFICATIONS & PREFERENCES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (
    type IN (
      'claim_submitted',
      'claim_approved',
      'claim_rejected',
      'handover_verification',
      'handover_completed',
      'matching_item_found'
    )
  ),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
  related_claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  matching_items BOOLEAN NOT NULL DEFAULT TRUE,
  claim_updates BOOLEAN NOT NULL DEFAULT TRUE,
  handover_reminders BOOLEAN NOT NULL DEFAULT TRUE,
  email_digest BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 7. ISSUE REPORTS & AUDIT ACTIVITY LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.issue_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT NOT NULL CHECK (char_length(details) BETWEEN 3 AND 1000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_label TEXT NOT NULL,
  target_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- 8. UPDATED_AT TRIGGERS & AUTH PROFILE AUTO-PROVISIONING
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_items_updated_at ON public.items;
CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_claims_updated_at ON public.claims;
CREATE TRIGGER trg_claims_updated_at
  BEFORE UPDATE ON public.claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_handovers_updated_at ON public.handovers;
CREATE TRIGGER trg_handovers_updated_at
  BEFORE UPDATE ON public.handovers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_issue_reports_updated_at ON public.issue_reports;
CREATE TRIGGER trg_issue_reports_updated_at
  BEFORE UPDATE ON public.issue_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a student profile on Supabase Auth signup (never trusts client role)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, college_email, student_id, department, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    LOWER(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'student_id', 'STU-' || UPPER(LEFT(NEW.id::TEXT, 8))),
    COALESCE(NEW.raw_user_meta_data->>'department', 'General Studies'),
    'student'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 9. ATOMIC CLAIM APPROVAL & HANDOVER VERIFICATION FUNCTIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_claim_with_handover(
  p_claim_id UUID,
  p_reviewer_id UUID,
  p_reviewer_note TEXT,
  p_code_hash TEXT,
  p_encrypted_code TEXT,
  p_expires_at TIMESTAMPTZ
)
RETURNS TABLE (
  claim_id UUID,
  item_id UUID,
  claimant_id UUID,
  item_title TEXT
)
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim public.claims%ROWTYPE;
  v_item public.items%ROWTYPE;
BEGIN
  SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLAIM_NOT_FOUND';
  END IF;

  IF v_claim.status <> 'pending' THEN
    RAISE EXCEPTION 'CLAIM_NOT_PENDING';
  END IF;

  SELECT * INTO v_item FROM public.items WHERE id = v_claim.item_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ITEM_NOT_FOUND';
  END IF;

  IF v_item.status IN ('returned', 'closed') THEN
    RAISE EXCEPTION 'ITEM_ALREADY_CLOSED';
  END IF;

  -- Mark target claim approved
  UPDATE public.claims
  SET status = 'approved',
      reviewer_note = COALESCE(NULLIF(TRIM(p_reviewer_note), ''), reviewer_note),
      reviewed_by = p_reviewer_id,
      updated_at = NOW()
  WHERE id = p_claim_id;

  -- Reject any competing pending claims on the same item
  UPDATE public.claims
  SET status = 'rejected',
      reviewer_note = 'Another verified claim for this item was approved.',
      reviewed_by = p_reviewer_id,
      updated_at = NOW()
  WHERE item_id = v_claim.item_id
    AND id <> p_claim_id
    AND status = 'pending';

  -- Update item status to claimed
  UPDATE public.items
  SET status = 'claimed',
      updated_at = NOW()
  WHERE id = v_claim.item_id;

  -- Upsert handover record with hashed verification code
  INSERT INTO public.handovers (
    claim_id,
    item_id,
    verification_code_hash,
    encrypted_code_token,
    status,
    expires_at
  )
  VALUES (
    p_claim_id,
    v_claim.item_id,
    p_code_hash,
    p_encrypted_code,
    'pending',
    p_expires_at
  )
  ON CONFLICT (claim_id) DO UPDATE
  SET verification_code_hash = EXCLUDED.verification_code_hash,
      encrypted_code_token = EXCLUDED.encrypted_code_token,
      status = 'pending',
      expires_at = EXCLUDED.expires_at,
      verified_at = NULL,
      verified_by = NULL,
      updated_at = NOW();

  RETURN QUERY SELECT v_claim.id, v_claim.item_id, v_claim.claimant_id, v_item.title;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.complete_handover_verification(
  p_claim_id UUID,
  p_staff_id UUID
)
RETURNS TABLE (
  claim_id UUID,
  item_id UUID,
  claimant_id UUID,
  item_title TEXT
)
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim public.claims%ROWTYPE;
  v_handover public.handovers%ROWTYPE;
  v_item_title TEXT;
BEGIN
  SELECT * INTO v_claim FROM public.claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLAIM_NOT_FOUND';
  END IF;

  IF v_claim.status <> 'approved' THEN
    RAISE EXCEPTION 'CLAIM_NOT_APPROVED';
  END IF;

  SELECT * INTO v_handover FROM public.handovers WHERE claim_id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'HANDOVER_NOT_FOUND';
  END IF;

  IF v_handover.status <> 'pending' THEN
    RAISE EXCEPTION 'HANDOVER_ALREADY_USED';
  END IF;

  IF v_handover.expires_at < NOW() THEN
    UPDATE public.handovers SET status = 'expired', updated_at = NOW() WHERE id = v_handover.id;
    RAISE EXCEPTION 'HANDOVER_EXPIRED';
  END IF;

  UPDATE public.handovers
  SET status = 'completed',
      verified_at = NOW(),
      verified_by = p_staff_id,
      encrypted_code_token = NULL,
      updated_at = NOW()
  WHERE id = v_handover.id;

  UPDATE public.claims
  SET status = 'completed',
      updated_at = NOW()
  WHERE id = p_claim_id;

  UPDATE public.items
  SET status = 'returned',
      updated_at = NOW()
  WHERE id = v_claim.item_id
  RETURNING title INTO v_item_title;

  RETURN QUERY SELECT v_claim.id, v_claim.item_id, v_claim.claimant_id, v_item_title;
END;
$$ LANGUAGE plpgsql;
