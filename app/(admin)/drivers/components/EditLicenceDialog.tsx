"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IdCard } from "lucide-react";
import {
  LICENCE_AUTHORITIES,
  isKnownLicenceAuthority,
} from "@/lib/features/drivers/licence-authorities";

export type LicenceDetailsValue = {
  issuing_authority: string | null;
  licence_number: string | null;
};

interface EditLicenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentLabel: string;
  currentAuthority: string | null;
  currentNumber: string | null;
  onSave: (value: LicenceDetailsValue) => Promise<void>;
  isProcessing?: boolean;
}

export function EditLicenceDialog({
  open,
  onOpenChange,
  documentLabel,
  currentAuthority,
  currentNumber,
  onSave,
  isProcessing = false,
}: EditLicenceDialogProps) {
  const [authority, setAuthority] = useState("");
  const [otherAuthority, setOtherAuthority] = useState("");
  const [licenceNumber, setLicenceNumber] = useState("");

  useEffect(() => {
    if (!open) return;
    const current = currentAuthority?.trim() || "";
    if (!current) {
      setAuthority("");
      setOtherAuthority("");
    } else if (isKnownLicenceAuthority(current)) {
      setAuthority(current);
      setOtherAuthority("");
    } else {
      setAuthority("Other");
      setOtherAuthority(current);
    }
    setLicenceNumber(currentNumber?.trim() || "");
  }, [open, currentAuthority, currentNumber]);

  const resolvedAuthority =
    authority === "Other" ? otherAuthority.trim() : authority.trim();

  const handleSave = async () => {
    try {
      await onSave({
        issuing_authority: resolvedAuthority || null,
        licence_number: licenceNumber.trim() || null,
      });
      onOpenChange(false);
    } catch {
      // Parent already shows the error toast.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IdCard className="h-5 w-5 text-primary" />
            Licence details
          </DialogTitle>
          <DialogDescription>
            Record who issued <strong>{documentLabel}</strong> and the licence
            number so you can check it on the issuer register.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Issuing authority</Label>
            <Select value={authority || undefined} onValueChange={setAuthority}>
              <SelectTrigger>
                <SelectValue placeholder="Select TfL or council" />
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

          {authority === "Other" && (
            <div className="space-y-2">
              <Label htmlFor="other-authority">Council name</Label>
              <Input
                id="other-authority"
                value={otherAuthority}
                onChange={(e) => setOtherAuthority(e.target.value)}
                placeholder="e.g. Havering"
                disabled={isProcessing}
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="licence-number">Licence number</Label>
            <Input
              id="licence-number"
              value={licenceNumber}
              onChange={(e) => setLicenceNumber(e.target.value)}
              placeholder="As printed on the badge / licence"
              disabled={isProcessing}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isProcessing}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={isProcessing}>
            {isProcessing ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
