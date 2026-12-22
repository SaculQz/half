import Link from "next/link";
export default function NotFound() {
  return (
    <div className="max-w-xl">
      <h1>Nothing at this address</h1>
      <p className="mt-2 text-soft">Game pages are published about two days before tip-off, so this one may not exist yet.</p>
      <p className="mt-4"><Link href="/" className="link">See this week&rsquo;s games</Link></p>
    </div>
  );
}
