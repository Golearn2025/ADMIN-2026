"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  displayNameFromUser,
  profilePhotoFromUser,
} from "@/lib/auth/admin-profile";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type AuthUserInfo = {
  email: string;
  name: string;
  photoUrl: string | null;
};

export function UserMenu() {
  const [info, setInfo] = useState<AuthUserInfo | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    const load = async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled || !data.user) return;
      setInfo({
        email: data.user.email || "—",
        name: displayNameFromUser(data.user),
        photoUrl: profilePhotoFromUser(data.user),
      });
    };

    void load();
    const onFocus = () => {
      void load();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 overflow-hidden rounded-full bg-muted p-0"
          aria-label="Account menu"
        >
          {info?.photoUrl ? (
            <Avatar
              src={info.photoUrl}
              alt={info.name}
              fallback={info.name}
              className="h-8 w-8"
            />
          ) : (
            <User className="h-4 w-4 text-muted-foreground" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5 font-normal">
          <div className="truncate text-sm font-medium text-foreground">
            {info?.name || "Loading…"}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {info?.email || ""}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile" className="cursor-pointer">
            <User className="mr-2 h-4 w-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/sign-out" className="cursor-pointer">
            <LogOut className="mr-2 h-4 w-4" />
            Sign out
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
