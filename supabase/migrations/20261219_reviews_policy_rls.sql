-- ============================================================================
-- Tiqsey Visitor Review & Rating Policy — Supabase Schema & RLS Migration
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- Enforces authentication, completed-booking verification, single review per
-- booking, Pending moderation workflow, and approved-only public reads at the
-- database layer.
-- ============================================================================

-- 1. Create or extend public.reviews table
CREATE TABLE IF NOT EXISTS public.reviews (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE,
  attraction_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_email TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL CHECK (char_length(btrim(comment)) >= 10 AND char_length(comment) <= 2000),
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  verified_booking BOOLEAN NOT NULL DEFAULT TRUE,
  moderation_note TEXT DEFAULT '',
  moderated_by TEXT DEFAULT '',
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade existing table installations safely
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS verified_booking BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS moderation_note TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS moderated_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Ensure constraints exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_booking_id_key'
  ) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_booking_id_key UNIQUE (booking_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_rating_range_chk'
  ) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_rating_range_chk CHECK (rating >= 1 AND rating <= 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reviews_status_chk'
  ) THEN
    ALTER TABLE public.reviews ADD CONSTRAINT reviews_status_chk CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_booking_id_unique ON public.reviews (booking_id);
CREATE INDEX IF NOT EXISTS idx_reviews_attraction_status ON public.reviews (attraction_id, status);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON public.reviews (user_id);

-- 2. Admin helper function (checks JWT role claim or app_metadata role)
CREATE OR REPLACE FUNCTION public.is_tiqsey_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT
    coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'super_admin', 'operations', 'booking_manager')
    OR coalesce((auth.jwt() ->> 'role'), '') = 'service_role'
    OR lower(coalesce((auth.jwt() ->> 'email'), '')) IN (
      'admin@tiqsey.com',
      'superadmin@tiqsey.com',
      'bigbakket@gmail.com'
    );
$$;

-- 3. Trigger to enforce pending status on insert and maintain updated_at
CREATE OR REPLACE FUNCTION public.enforce_review_policy_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Always force newly submitted visitor reviews into pending moderation
    IF NOT public.is_tiqsey_admin() THEN
      NEW.status := 'pending';
      NEW.verified_booking := TRUE;
      NEW.user_email := lower(coalesce(auth.jwt() ->> 'email', ''));
      NEW.moderation_note := '';
      NEW.moderated_by := '';
      NEW.moderated_at := NULL;
    END IF;
    NEW.created_at := coalesce(NEW.created_at, NOW());
    NEW.updated_at := NOW();
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_enforce_policy ON public.reviews;
CREATE TRIGGER trg_reviews_enforce_policy
  BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_review_policy_defaults();

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read approved reviews" ON public.reviews;
DROP POLICY IF EXISTS "Users read own reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admins read all reviews" ON public.reviews;
DROP POLICY IF EXISTS "Verified customers insert own review" ON public.reviews;
DROP POLICY IF EXISTS "Admins moderate reviews" ON public.reviews;
DROP POLICY IF EXISTS "Admins delete reviews" ON public.reviews;

-- Public visitors (signed-in or anonymous) can ONLY view approved reviews
CREATE POLICY "Public read approved reviews"
  ON public.reviews
  FOR SELECT
  TO anon, authenticated
  USING (status = 'approved');

-- Registered customers can view their own pending/rejected reviews
CREATE POLICY "Users read own reviews"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()::text
    OR lower(user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- Admins can view every review regardless of moderation state
CREATE POLICY "Admins read all reviews"
  ON public.reviews
  FOR SELECT
  TO authenticated
  USING (public.is_tiqsey_admin());

-- Only authenticated customers with a verified COMPLETED booking they own may submit
-- a single Pending review linked to that exact booking and activity
CREATE POLICY "Verified customers insert own review"
  ON public.reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()::text
    AND lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    AND status = 'pending'
    AND rating >= 1
    AND rating <= 5
    AND char_length(btrim(comment)) >= 10
    AND EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.id = reviews.booking_id
        AND b.attraction_id = reviews.attraction_id
        AND lower(coalesce(b.status, '')) = 'completed'
        AND lower(coalesce(b.payment_status, '')) <> 'refunded'
        AND nullif(btrim(coalesce(b.refunded_at::text, '')), '') IS NULL
        AND lower(coalesce(b.guest_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.reviews existing
      WHERE existing.booking_id = reviews.booking_id
    )
  );

-- Customers cannot approve, edit, or tamper with reviews; only admins can moderate
CREATE POLICY "Admins moderate reviews"
  ON public.reviews
  FOR UPDATE
  TO authenticated
  USING (public.is_tiqsey_admin())
  WITH CHECK (public.is_tiqsey_admin());

-- Only admins can remove reviews
CREATE POLICY "Admins delete reviews"
  ON public.reviews
  FOR DELETE
  TO authenticated
  USING (public.is_tiqsey_admin());

-- 5. Approved-only rating aggregate view for public activity display
CREATE OR REPLACE VIEW public.activity_rating_stats AS
SELECT
  attraction_id,
  round(avg(rating)::numeric, 1) AS average_rating,
  count(*)::integer AS total_reviews,
  count(*) FILTER (WHERE rating = 5)::integer AS stars_5,
  count(*) FILTER (WHERE rating = 4)::integer AS stars_4,
  count(*) FILTER (WHERE rating = 3)::integer AS stars_3,
  count(*) FILTER (WHERE rating = 2)::integer AS stars_2,
  count(*) FILTER (WHERE rating = 1)::integer AS stars_1
FROM public.reviews
WHERE status = 'approved'
GROUP BY attraction_id;

GRANT SELECT ON public.activity_rating_stats TO anon, authenticated;

-- 6. Safe public view exposing only approved review fields (no email or internal moderation data)
CREATE OR REPLACE VIEW public.public_reviews AS
SELECT
  id,
  attraction_id,
  user_name,
  rating,
  comment,
  photos_json,
  verified_booking,
  created_at
FROM public.reviews
WHERE status = 'approved';

GRANT SELECT ON public.public_reviews TO anon, authenticated;
