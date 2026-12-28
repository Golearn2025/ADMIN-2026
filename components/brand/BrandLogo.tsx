import { cn } from "@/lib/utils";

export function BrandLogo({
  className,
  alt = "Vantage Lane",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src="/api/brand/logo"
      alt={alt}
      className={cn("object-contain", className)}
    />
  );
}
