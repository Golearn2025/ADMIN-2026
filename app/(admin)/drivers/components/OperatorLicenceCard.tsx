"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Building2 } from "lucide-react";
import {
  LICENCE_AUTHORITIES,
  isKnownLicenceAuthority,
} from "@/lib/features/drivers/licence-authorities";

interface OperatorLicenceCardProps {
  driverId: string;
  authority: string | null;
  number: string | null;
  expiry: string | null;
  onSaved: () => void;
}

export function OperatorLicenceCard({
  driverId,
  authority,
  number,
  expiry,
  onSaved,
}: OperatorLicenceCardProps) {
  const [selected, setSelected] = useState("");
  const [other, setOther] = useState("");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const current = authority?.trim() || "";
    if (!current) {
      setSelected("");
      setOther("");
    } else if (isKnownLicenceAuthority(current)) {
      setSelected(current);
      setOther("");
    } else {
      setSelected("Other");
      setOther(current);
    }
    setLicenceNumber(number?.trim() || "");
    setExpiryDate(expiry ? expiry.slice(0, 10) : "");
  }, [authority, number, expiry]);

  const resolvedAuthority = selected === "Other" ? other.trim() : selected.trim();

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/drivers/${driverId}/operator-licence`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operator_licence_authority: resolvedAuthority || null,
          operator_licence_number: licenceNumber.trim() || null,
          operator_licence_expiry: expiryDate || null,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save operator licence");
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10">
          <Building2 className="h-5 w-5 text-sky-600" />
        </div>
        <div>
          <h2 className="text-lg font-bold">Operator licence</h2>
          <p className="text-sm text-muted-foreground">
            Optional. Many drivers also hold a PHV operator licence. Leave empty if they do not.
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-2">
          <Label>Issuing authority</Label>
          <Select value={selected || undefined} onValueChange={setSelected}>
            <SelectTrigger>
              <SelectValue placeholder="TfL or council" />
            </SelectTrigger>
            <SelectContent>
              {LICENCE_AUTHORITIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="operator-licence-number">Licence number</Label>
          <Input
            id="operator-licence-number"
            value={licenceNumber}
            onChange={(e) => setLicenceNumber(e.target.value)}
            placeholder="Optional"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="operator-licence-expiry">Expiry</Label>
          <Input
            id="operator-licence-expiry"
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
          />
        </div>
      </div>

      {selected === "Other" && (
        <div className="space-y-2">
          <Label htmlFor="operator-other-authority">Council name</Label>
          <Input
            id="operator-other-authority"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            placeholder="e.g. Havering"
          />
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} disabled={saving}>
          {saving ? "Saving..." : "Save operator licence"}
        </Button>
      </div>
    </div>
  );
}
