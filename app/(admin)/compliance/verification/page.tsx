import { redirect } from "next/navigation";

export default function VerificationRedirectPage() {
  redirect("/documents?filter=needs_review");
}
