-- Three switches for the alerts the team gets when a booking arrives (phone call, SMS, WhatsApp).
-- Read by the site before every alert (src/lib/notifications/dispatchChannelSettings.ts) and edited in the
-- admin under Settings > Alerts. All on by default, so nothing changes until someone switches one off.
ALTER TABLE public.dispatch_org_settings
  ADD COLUMN IF NOT EXISTS alert_call_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_sms_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS alert_whatsapp_enabled boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.dispatch_org_settings.alert_call_enabled IS
  'New-booking phone call to the dispatch numbers, and its reminder call.';
COMMENT ON COLUMN public.dispatch_org_settings.alert_sms_enabled IS
  'New-booking SMS to the dispatch numbers.';
COMMENT ON COLUMN public.dispatch_org_settings.alert_whatsapp_enabled IS
  'New-booking WhatsApp message to the dispatch numbers.';
