-- =============================================================================
-- Campus Lost & Found Portal — Row-Level Security (RLS) Policies
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Helper function: checks whether current JWT user holds staff or admin role in profiles
CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('staff', 'admin')
  );
$$;

-- -----------------------------------------------------------------------------
-- PROFILES: users view own profile; staff/admin view all; users cannot elevate own role
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_own_or_staff ON public.profiles;
CREATE POLICY profiles_select_own_or_staff ON public.profiles
  FOR SELECT
  USING (auth.uid() = id OR public.is_staff_or_admin());

DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
CREATE POLICY profiles_update_own_safe ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- ITEMS: readable by authenticated/anon (no contact info in table), writable by owner/staff
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS items_select_public ON public.items;
CREATE POLICY items_select_public ON public.items
  FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS items_insert_authenticated ON public.items;
CREATE POLICY items_insert_authenticated ON public.items
  FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS items_update_owner_or_staff ON public.items;
CREATE POLICY items_update_owner_or_staff ON public.items
  FOR UPDATE
  USING (auth.uid() = reporter_id OR public.is_staff_or_admin())
  WITH CHECK (auth.uid() = reporter_id OR public.is_staff_or_admin());

DROP POLICY IF EXISTS items_delete_staff_or_admin ON public.items;
CREATE POLICY items_delete_staff_or_admin ON public.items
  FOR DELETE
  USING (public.is_staff_or_admin());

-- -----------------------------------------------------------------------------
-- PHOTOS: publicly readable for item listings; insertable by item reporter or staff
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS photos_select_public ON public.photos;
CREATE POLICY photos_select_public ON public.photos
  FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS photos_insert_owner_or_staff ON public.photos;
CREATE POLICY photos_insert_owner_or_staff ON public.photos
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = photos.item_id
        AND (items.reporter_id = auth.uid() OR public.is_staff_or_admin())
    )
  );

DROP POLICY IF EXISTS photos_delete_staff_or_owner ON public.photos;
CREATE POLICY photos_delete_staff_or_owner ON public.photos
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.items
      WHERE items.id = photos.item_id
        AND (items.reporter_id = auth.uid() OR public.is_staff_or_admin())
    )
  );

-- -----------------------------------------------------------------------------
-- CLAIMS: strict privacy — private_proof visible ONLY to claimant or staff/admin
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS claims_select_claimant_or_staff ON public.claims;
CREATE POLICY claims_select_claimant_or_staff ON public.claims
  FOR SELECT
  USING (auth.uid() = claimant_id OR public.is_staff_or_admin());

DROP POLICY IF EXISTS claims_insert_claimant ON public.claims;
CREATE POLICY claims_insert_claimant ON public.claims
  FOR INSERT
  WITH CHECK (
    auth.uid() = claimant_id
    AND status = 'pending'
  );

DROP POLICY IF EXISTS claims_update_withdraw_own ON public.claims;
CREATE POLICY claims_update_withdraw_own ON public.claims
  FOR UPDATE
  USING (auth.uid() = claimant_id AND status = 'pending')
  WITH CHECK (auth.uid() = claimant_id AND status = 'withdrawn');

DROP POLICY IF EXISTS claims_update_staff ON public.claims;
CREATE POLICY claims_update_staff ON public.claims
  FOR UPDATE
  USING (public.is_staff_or_admin())
  WITH CHECK (public.is_staff_or_admin());

-- -----------------------------------------------------------------------------
-- HANDOVERS: staff/admin only (claimants receive code via server-authorized API/notifications)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS handovers_staff_only ON public.handovers;
CREATE POLICY handovers_staff_only ON public.handovers
  FOR ALL
  USING (public.is_staff_or_admin())
  WITH CHECK (public.is_staff_or_admin());

-- -----------------------------------------------------------------------------
-- NOTIFICATIONS & PREFERENCES: user-scoped
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS notification_prefs_own ON public.notification_preferences;
CREATE POLICY notification_prefs_own ON public.notification_preferences
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- ISSUE REPORTS & ACTIVITY LOGS
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS issue_reports_insert_auth ON public.issue_reports;
CREATE POLICY issue_reports_insert_auth ON public.issue_reports
  FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS issue_reports_staff_read_update ON public.issue_reports;
CREATE POLICY issue_reports_staff_read_update ON public.issue_reports
  FOR SELECT
  USING (auth.uid() = reporter_id OR public.is_staff_or_admin());

DROP POLICY IF EXISTS issue_reports_staff_update ON public.issue_reports;
CREATE POLICY issue_reports_staff_update ON public.issue_reports
  FOR UPDATE
  USING (public.is_staff_or_admin())
  WITH CHECK (public.is_staff_or_admin());

DROP POLICY IF EXISTS activity_logs_staff_select ON public.activity_logs;
CREATE POLICY activity_logs_staff_select ON public.activity_logs
  FOR SELECT
  USING (public.is_staff_or_admin());
