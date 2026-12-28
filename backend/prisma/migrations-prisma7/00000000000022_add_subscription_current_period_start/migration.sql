-- Start of the subscription's current billing period, moved forward on renewal.
-- NULL means the first period, which starts at active_from. active_from keeps the
-- original start date so prorated subscription revenue survives renewals.
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "current_period_start" timestamptz;
