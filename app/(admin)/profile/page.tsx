"use client";

import { useEffect, useState } from "react";
import { Camera, Shield, UserCircle } from "lucide-react";
import { PageHeader } from "@/components/common";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AdminProfile = {
  email: string;
  name: string;
  photoUrl: string | null;
  role: string | null;
  organizationName: string | null;
  isSuperAdmin: boolean;
};

export default function AdminProfilePage() {
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/profile");
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Failed to load profile");
        return;
      }
      setProfile(data);
      setName(data.name || "");
    } catch {
      setError("Failed to load profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const response = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Failed to save profile");
        return;
      }
      setProfile((current) => (current ? { ...current, name: data.name } : current));
      setSaved(true);
    } catch {
      setError("Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("photo", file);
      const response = await fetch("/api/admin/profile/photo", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Failed to upload photo");
        return;
      }
      setProfile((current) =>
        current ? { ...current, photoUrl: data.photoUrl } : current
      );
    } catch {
      setError("Failed to upload photo");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        subtitle="Your admin identity, role, and photo"
      />

      <div className="space-y-4 px-3 sm:px-4 md:px-6">
        {loading ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              Loading profile…
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
            <Card>
              <CardContent className="flex flex-col items-center gap-4 p-6">
                <Avatar
                  src={profile?.photoUrl}
                  alt={profile?.name || "Admin"}
                  fallback={profile?.name || "Admin"}
                  className="h-28 w-28 text-2xl"
                />
                <div className="text-center">
                  <p className="font-medium">{profile?.name || "Admin"}</p>
                  <p className="text-sm text-muted-foreground">{profile?.email}</p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent">
                  <Camera className="h-4 w-4" />
                  {uploading ? "Uploading…" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void handlePhoto(file);
                    }}
                  />
                </label>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserCircle className="h-4 w-4 text-muted-foreground" />
                  Account
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {profile?.role ? (
                    <Badge variant="secondary">{profile.role.toUpperCase()}</Badge>
                  ) : null}
                  {profile?.isSuperAdmin ? (
                    <Badge>Super admin</Badge>
                  ) : null}
                  {profile?.organizationName ? (
                    <Badge variant="outline">{profile.organizationName}</Badge>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-name">Display name</Label>
                  <Input
                    id="profile-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-email">Email</Label>
                  <Input id="profile-email" value={profile?.email || ""} disabled />
                </div>

                <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                  <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
                    <Shield className="h-4 w-4" />
                    Access
                  </div>
                  Root, owner, and admin can open this Admin panel. Operator and
                  member need an admin role before they can sign in here.
                </div>

                {error ? <p className="text-sm text-destructive">{error}</p> : null}
                {saved ? (
                  <p className="text-sm text-muted-foreground">Profile saved.</p>
                ) : null}

                <Button onClick={() => void handleSave()} disabled={saving || !name.trim()}>
                  {saving ? "Saving…" : "Save profile"}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
