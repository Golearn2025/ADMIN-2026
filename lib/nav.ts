import {
    Bell,
    Briefcase,
    Building2,
    Calculator,
    Calendar,
    Car,
    CreditCard,
    DollarSign,
    FileText,
    ClipboardList,
    ShieldCheck,
    LayoutDashboard,
    LogOut,
    Map,
    MessagesSquare,
    MessageSquare,
    Plus,
    Receipt,
    RotateCcw,
    Settings,
    TrendingUp,
    Truck,
    UserCircle,
    Users,
    BarChart3,
    Wallet,
    Zap,
    Sparkles,
    type LucideIcon
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

export interface NavGroup {
  title: string;
  icon?: LucideIcon;
  items: NavItem[];
}

export const navConfig: NavGroup[] = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    title: "Bookings",
    icon: Calendar,
    items: [
      {
        title: "All Bookings",
        href: "/bookings",
        icon: Calendar,
      },
      {
        title: "Jobs",
        href: "/jobs",
        icon: Briefcase,
      },
      {
        title: "New Job",
        href: "/jobs/new",
        icon: Plus,
        badge: "New",
      },
      {
        title: "Job Dispatch",
        href: "/dispatch",
        icon: Zap,
      },
      {
        title: "Live Map",
        href: "/live-map",
        icon: Map,
      },
    ],
  },
  {
    title: "Finance",
    icon: DollarSign,
    items: [
      {
        title: "Driver Payouts",
        href: "/driver-payouts",
        icon: Wallet,
      },
      {
        title: "Payments",
        href: "/payments",
        icon: DollarSign,
      },
      {
        title: "Refunds",
        href: "/refunds",
        icon: RotateCcw,
      },
      {
        title: "Operating Costs",
        href: "/operating-costs",
        icon: Receipt,
      },
      {
        title: "Financial Operations",
        href: "/financial-operations",
        icon: Calculator,
      },
      {
        title: "Financial Overview",
        href: "/financials",
        icon: TrendingUp,
      },
    ],
  },
  {
    title: "Fleet",
    icon: Truck,
    items: [
      {
        title: "Drivers",
        href: "/drivers",
        icon: UserCircle,
      },
      {
        title: "Vehicles",
        href: "/vehicles",
        icon: Car,
      },
      {
        title: "Documents",
        href: "/documents",
        icon: FileText,
      },
      {
        title: "Chauffeur Intelligence",
        href: "/chauffeur-intelligence",
        icon: Sparkles,
      },
    ],
  },
  {
    title: "Customers",
    icon: Users,
    items: [
      {
        title: "Customers",
        href: "/customers",
        icon: Users,
      },
      {
        title: "Billing",
        href: "/billing",
        icon: CreditCard,
      },
    ],
  },
  {
    title: "Organization",
    icon: Building2,
    items: [
      {
        title: "Team & Roles",
        href: "/team",
        icon: Users,
      },
      {
        title: "Organizations",
        href: "/organizations",
        icon: Building2,
      },
    ],
  },
  {
    title: "Communications",
    icon: MessageSquare,
    items: [
      {
        title: "Notifications",
        href: "/communications/notifications",
        icon: Bell,
      },
      {
        title: "Automations",
        href: "/communications/automations",
        icon: Zap,
      },
      {
        title: "Messages",
        href: "/communications/messages",
        icon: MessagesSquare,
      },
    ],
  },
  {
    title: "Tools",
    icon: Calculator,
    items: [
      {
        title: "Prices",
        href: "/prices",
        icon: Calculator,
      },
      {
        title: "Market Pricing",
        href: "/market-pricing",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "Compliance",
    icon: ShieldCheck,
    items: [
      { title: "Compliance Overview", href: "/compliance", icon: ShieldCheck },
      { title: "Document Intelligence", href: "/compliance/documents", icon: FileText },
      { title: "Licence Verification", href: "/compliance/verification", icon: ClipboardList },
      { title: "Driver Register", href: "/compliance/drivers", icon: UserCircle },
      { title: "Vehicle Register", href: "/compliance/vehicles", icon: Car },
      { title: "Staff & DBS", href: "/compliance/staff", icon: Users },
      { title: "Complaints & Compliments", href: "/compliance/complaints", icon: MessageSquare },
      { title: "Lost & Found", href: "/compliance/lost-found", icon: Briefcase },
      { title: "Incidents", href: "/compliance/incidents", icon: Bell },
      { title: "Subcontractors", href: "/compliance/subcontractors", icon: Building2 },
      { title: "Operator Compliance", href: "/compliance/operator", icon: ClipboardList },
      { title: "Inspections", href: "/compliance/inspections", icon: FileText },
    ],
  },
  {
    title: "Reports",
    icon: ClipboardList,
    items: [
      { title: "Reports Centre", href: "/reports", icon: ClipboardList },
      { title: "TfL & Compliance Reports", href: "/reports/tfl", icon: FileText },
      { title: "Financial Reports", href: "/reports/financial", icon: DollarSign },
      { title: "Driver Reports", href: "/reports/drivers", icon: UserCircle },
      { title: "Vehicle Reports", href: "/reports/vehicles", icon: Car },
      { title: "Operational Reports", href: "/reports/operational", icon: Calendar },
      { title: "Report History", href: "/reports/history", icon: ClipboardList },
      { title: "Document extraction", href: "/reports/extraction", icon: FileText },
    ],
  },
];

export const bottomNavItems: NavItem[] = [
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
  {
    title: "Sign Out",
    href: "/sign-out",
    icon: LogOut,
  },
];
