-- New operational cases start as Reported. Existing Open complaints/incidents
-- keep the same meaning and move onto the reported workflow.
UPDATE public.ops_cases
SET status = 'Reported',
    updated_at = now()
WHERE status = 'Open'
  AND case_kind IN ('complaint', 'compliment', 'incident');
