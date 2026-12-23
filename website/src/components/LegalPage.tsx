import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function LegalPage({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 md:py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-terra transition mb-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Spoonful
      </Link>
      <p className="text-xs font-semibold tracking-[0.18em] text-terra">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl md:text-5xl text-ink font-medium">
        {title}
      </h1>
      <p className="mt-2 text-xs text-muted">
        Last updated{" "}
        {new Date().toLocaleString("en-US", {
          month: "long",
          year: "numeric",
        })}
      </p>
      <div className="legal-body mt-8 space-y-4 text-[15px] leading-relaxed text-ink/90">
        {children}
      </div>
    </article>
  );
}
