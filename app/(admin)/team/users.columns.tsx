import { DataTableColumn } from "@/components/table/data-table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { TeamMember } from "./types";

const formatTimeAgo = (date: string) => {
  const now = new Date();
  const past = new Date(date);
  const diffMs = now.getTime() - past.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? "s" : ""} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
  if (diffDays < 30) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} month${diffMonths > 1 ? "s" : ""} ago`;
  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears} year${diffYears > 1 ? "s" : ""} ago`;
};

const getRoleBadgeVariant = (role: string) => {
  switch (role) {
    case "root":
      return "destructive";
    case "owner":
      return "default";
    case "admin":
      return "secondary";
    case "operator":
      return "outline";
    default:
      return "outline";
  }
};

export type TeamColumnHandlers = {
  onEditRole: (member: TeamMember) => void;
  onRemove: (member: TeamMember) => void;
  onResetPassword: (member: TeamMember) => void;
};

export function createColumns({
  onEditRole,
  onRemove,
  onResetPassword,
}: TeamColumnHandlers): DataTableColumn<TeamMember>[] {
  return [
    {
      key: "email",
      header: "Email",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar
            src={row.photo_url}
            alt={row.name || row.email}
            fallback={row.name || row.email}
            className="h-9 w-9 text-xs"
          />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-foreground">
              {row.name || row.email}
            </span>
            <span className="truncate text-xs text-muted-foreground">{row.email}</span>
          </div>
        </div>
      ),
      width: "28%",
    },
    {
      key: "role",
      header: "Role",
      cell: (row) => (
        <Badge variant={getRoleBadgeVariant(row.role)}>
          {row.role.toUpperCase()}
        </Badge>
      ),
      width: "12%",
    },
    {
      key: "last_sign_in",
      header: "Last Sign In",
      cell: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.last_sign_in_at ? formatTimeAgo(row.last_sign_in_at) : "Never"}
        </span>
      ),
      width: "18%",
    },
    {
      key: "created_at",
      header: "Added",
      cell: (row) => (
        <span className="text-sm text-muted-foreground">
          {row.created_at ? formatTimeAgo(row.created_at) : "—"}
        </span>
      ),
      width: "18%",
    },
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="text-xs text-primary hover:underline"
            onClick={() => onEditRole(row)}
          >
            Edit Role
          </button>
          <button
            type="button"
            className="text-xs text-primary hover:underline"
            onClick={() => onResetPassword(row)}
          >
            Reset password
          </button>
          <button
            type="button"
            className="text-xs text-destructive hover:underline"
            onClick={() => onRemove(row)}
          >
            Remove
          </button>
        </div>
      ),
      width: "24%",
    },
  ];
}
