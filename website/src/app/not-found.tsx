import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs font-semibold tracking-[0.16em] text-terra">404</p>
      <h1 className="mt-2 font-serif text-4xl">This page is not on the menu.</h1>
      <p className="mt-3 text-muted">The link may be old. Head back to the kitchen.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full bg-terra px-5 py-2.5 text-sm font-medium text-white"
      >
        Back to Spoonful
      </Link>
    </div>
  );
}
