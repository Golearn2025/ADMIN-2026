# Phase 3C — controlled import plan

Shadow review decisions stay in `.data/ocr-shadow`. They are excluded from Git.

A future production import would copy administrator-confirmed field values and audit events into the existing document field and audit architecture.

This import is not active. Phase 3C acceptance does not write production records.

The dry-run planner is `prepareShadowImportPlan()`. It reads local decisions and corrections and returns the rows that a later authorised import would consider.

Completed shadow reviews must survive local restarts and later deployment work so the administrator does not repeat them.
