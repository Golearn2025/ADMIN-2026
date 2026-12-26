import { createAdminClient } from "@/lib/supabase/admin";

const MAX_BYTES = 12 * 1024 * 1024;

function parseStorageObject(fileUrl: string): { bucket: string; path: string } | null {
  try {
    const url = new URL(fileUrl);
    const markers = ["/storage/v1/object/public/", "/storage/v1/object/sign/", "/storage/v1/object/authenticated/"];
    for (const marker of markers) {
      const index = url.pathname.indexOf(marker);
      if (index === -1) continue;
      const rest = decodeURIComponent(url.pathname.slice(index + marker.length));
      const slash = rest.indexOf("/");
      if (slash <= 0) return null;
      return { bucket: rest.slice(0, slash), path: rest.slice(slash + 1) };
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedDocumentUrl(fileUrl: string) {
  try {
    const url = new URL(fileUrl);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(".supabase.co") &&
      url.pathname.includes("/storage/v1/object/")
    );
  } catch {
    return false;
  }
}

export async function downloadDocumentBytes(fileUrl: string): Promise<Buffer> {
  if (!isAllowedDocumentUrl(fileUrl)) {
    throw new Error("Document file location is not allowed");
  }

  const admin = createAdminClient();
  const storageObject = parseStorageObject(fileUrl);
  if (admin && storageObject) {
    const { data, error } = await admin.storage
      .from(storageObject.bucket)
      .download(storageObject.path);
    if (!error && data) {
      const bytes = Buffer.from(await data.arrayBuffer());
      if (bytes.length > MAX_BYTES) throw new Error("Document file is too large to scan");
      return bytes;
    }
  }

  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error("Document file could not be downloaded");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new Error("Document file is too large to scan");
  return bytes;
}
