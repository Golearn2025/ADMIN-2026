# Phase 6C rollback

Phase 6C wrote OCR proposals and additive SQL functions in VL NEW. Approvals, declared values, admin confirmations and live dispatch were left unchanged.

## OCR rollback

Restore `ocr_extracted` rows from the point backups captured before each write. The restore script writes OCR only.

- V5C missing first registration backup
- Bank statement OCR backup
- PHV OCR backup
- Insurance OCR backup was captured. Insurance originals were dry-run only.

## SQL rollback

The live 6B function definitions were dumped before the 6C apply. Rollback reapplies those definitions. Do not drop the 6-argument `admin_mot_operator_due` function, because existing views depend on it.

Enforcement remains off after rollback. Live job receiving continues to use the legacy rules.
