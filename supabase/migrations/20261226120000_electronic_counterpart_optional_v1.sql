-- Electronic counterpart has no expiry and must not block compliance.
-- Keep the file visible in Admin. Driver App is unchanged.

UPDATE public.required_documents
SET requirement_level = 'optional'
WHERE entity_type = 'driver'
  AND document_type = 'electronic_counterpart'
  AND requirement_level <> 'optional';
