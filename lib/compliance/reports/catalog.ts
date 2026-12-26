export type ReportCategory = "tfl" | "financial" | "drivers" | "vehicles" | "operational";

export type ReportDefinition = {
  id: string;
  category: ReportCategory;
  title: string;
  description: string;
  source: string;
  official: boolean;
};

export const REPORT_CATALOG: ReportDefinition[] = [
  { id: "tfl-weekly-drivers", category: "tfl", title: "TfL Weekly Driver Report", description: "Previous week driver upload fields.", source: "admin_driver_register_v1", official: true },
  { id: "tfl-weekly-vehicles", category: "tfl", title: "TfL Weekly Vehicle Report", description: "Previous week vehicle upload fields.", source: "admin_vehicle_register_v1", official: true },
  { id: "driver-register", category: "tfl", title: "Driver Register", description: "Original TfL driver register fields.", source: "admin_driver_register_v1", official: true },
  { id: "vehicle-register", category: "tfl", title: "Vehicle Register", description: "Original TfL vehicle register fields.", source: "admin_vehicle_register_v1", official: true },
  { id: "booking-register", category: "tfl", title: "Booking Register", description: "Twelve inspector booking columns plus extras.", source: "admin_booking_register_v1", official: true },
  { id: "staff-register", category: "tfl", title: "Staff & DBS Register", description: "Staff who accept or dispatch bookings.", source: "admin_staff_register_v1", official: true },
  { id: "complaints-register", category: "tfl", title: "Complaints & Compliments Register", description: "Operational complaint and compliment cases.", source: "admin_ops_cases_v1", official: true },
  { id: "lost-found-register", category: "tfl", title: "Lost & Found Register", description: "Lost and found property cases.", source: "admin_ops_cases_v1", official: true },
  { id: "incident-register", category: "tfl", title: "Incident Register", description: "Internal operational incidents.", source: "admin_ops_cases_v1", official: false },
  { id: "licence-verification", category: "tfl", title: "Licence Verification Report", description: "Driver, vehicle, DVLA, MOT and insurance checks.", source: "admin_licence_verification_v1", official: true },
  { id: "document-compliance", category: "tfl", title: "Document Compliance Report", description: "Ready, expired and incomplete drivers.", source: "admin_drivers_list_v4", official: false },
  { id: "fleet-capacity", category: "tfl", title: "Fleet Availability & Capacity Report", description: "Licensed capacity of 10 vehicles.", source: "admin_fleet_capacity_v1", official: true },
  { id: "subcontracted-bookings", category: "tfl", title: "Subcontracted Bookings Register", description: "Kept in historical records.", source: "compliance_subcontracted_bookings", official: true },
  { id: "operator-compliance", category: "tfl", title: "Operator Compliance Report", description: "Good operator checklist.", source: "operator_compliance_items", official: true },
  { id: "inspection-report", category: "tfl", title: "Inspection Report", description: "Inspection history and actions.", source: "operator_inspections", official: true },
  { id: "weekly-history", category: "tfl", title: "Weekly Submission History", description: "Saved weekly report versions.", source: "admin_report_history_v1", official: true },
  { id: "revenue", category: "financial", title: "Revenue Report", description: "Quoted and paid booking amounts.", source: "admin_booking_list", official: false },
  { id: "customer-payments", category: "financial", title: "Customer Payments Report", description: "Payment records.", source: "admin_booking_payments_list", official: false },
  { id: "outstanding-customer-payments", category: "financial", title: "Outstanding Customer Payments", description: "Unpaid or pending payments.", source: "admin_booking_list", official: false },
  { id: "driver-earnings", category: "financial", title: "Driver Earnings Report", description: "Existing payout job view.", source: "admin_driver_payout_jobs_v1", official: false },
  { id: "driver-payouts", category: "financial", title: "Driver Payouts Report", description: "Weekly payout status.", source: "admin_driver_payout_weekly_v1", official: false },
  { id: "outstanding-driver-payouts", category: "financial", title: "Outstanding Driver Payouts", description: "Unpaid driver amounts.", source: "admin_driver_payout_weekly_v1", official: false },
  { id: "refunds", category: "financial", title: "Refunds Report", description: "Refund records.", source: "admin_refunds_list", official: false },
  { id: "financial-summary", category: "financial", title: "Financial Summary", description: "Organisation earnings summary.", source: "admin_org_earnings_summary_v1", official: false },
  { id: "all-drivers", category: "drivers", title: "All Registered Drivers", description: "Every registered driver.", source: "admin_drivers_list_v4", official: false },
  { id: "active-drivers", category: "drivers", title: "Active Drivers", description: "Active driver accounts.", source: "admin_drivers_list_v4", official: false },
  { id: "inactive-drivers", category: "drivers", title: "Inactive Drivers", description: "Inactive driver accounts.", source: "admin_drivers_list_v4", official: false },
  { id: "pending-drivers", category: "drivers", title: "Pending Approval Drivers", description: "Drivers waiting for approval.", source: "admin_drivers_list_v4", official: false },
  { id: "approved-drivers", category: "drivers", title: "Approved Drivers", description: "Approved drivers.", source: "admin_drivers_list_v4", official: false },
  { id: "eligible-drivers", category: "drivers", title: "Drivers Eligible to Receive Jobs", description: "Existing platform eligibility.", source: "admin_drivers_list_v4", official: false },
  { id: "ineligible-drivers", category: "drivers", title: "Ineligible Drivers and Reasons", description: "Drivers who cannot receive jobs.", source: "admin_drivers_list_v4", official: false },
  { id: "online-drivers", category: "drivers", title: "Online Drivers", description: "Currently online Driver App users.", source: "admin_drivers_list_v4", official: false },
  { id: "drivers-by-authority", category: "drivers", title: "Drivers by Licensing Authority", description: "PHV authority from the driver register.", source: "admin_driver_register_v1", official: false },
  { id: "drivers-operator-licence", category: "drivers", title: "Drivers with Operator Licences", description: "Optional own operator licence.", source: "admin_drivers_list_v4", official: false },
  { id: "drivers-missing-docs", category: "drivers", title: "Drivers with Missing Documents", description: "Incomplete document sets.", source: "admin_drivers_list_v4", official: false },
  { id: "drivers-expired-docs", category: "drivers", title: "Drivers with Expired Documents", description: "Expired compliance.", source: "admin_drivers_list_v4", official: false },
  { id: "all-vehicles", category: "vehicles", title: "All Registered Vehicles", description: "Every registered vehicle.", source: "admin_vehicle_register_v1", official: false },
  { id: "vehicles-missing-docs", category: "vehicles", title: "Vehicles with Missing Documents", description: "Missing MOT, insurance or V5C copies.", source: "admin_vehicle_register_v1", official: false },
  { id: "vehicles-expired-docs", category: "vehicles", title: "Vehicles with Expired Documents", description: "Expired MOT, insurance or PHV licence.", source: "admin_vehicle_register_v1", official: false },
  { id: "booking-activity", category: "operational", title: "Booking Activity", description: "Bookings in the selected period.", source: "admin_booking_register_v1", official: false },
  { id: "completed-bookings", category: "operational", title: "Completed Bookings", description: "Completed journeys.", source: "admin_booking_list", official: false },
  { id: "cancelled-bookings", category: "operational", title: "Cancelled Bookings", description: "Cancelled bookings.", source: "admin_booking_list", official: false },
  { id: "upcoming-bookings", category: "operational", title: "Upcoming Bookings", description: "Future journeys.", source: "admin_booking_list", official: false },
  { id: "complaints-analysis", category: "operational", title: "Complaints Analysis", description: "Complaint volumes and status.", source: "admin_ops_cases_v1", official: false },
  { id: "lost-found-analysis", category: "operational", title: "Lost & Found Analysis", description: "Lost and found volumes.", source: "admin_ops_cases_v1", official: false },
];

export function reportById(id: string) {
  return REPORT_CATALOG.find((item) => item.id === id) || null;
}
