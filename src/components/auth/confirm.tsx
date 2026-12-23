"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { call } from "../play/store";
import { main, Problem, Spin } from "./fields";
import { useAuth } from "./host";

const SAY: Record<string, [string, string, string]> = { signup: ["Confirm your email", "One tap and your account is ready.", "Confirm my email"], recovery: ["Set a new password", "Carry on to choose a new password for your account.", "Continue"], email_change: ["Confirm your new email", "This finishes the change you asked for in Settings.", "Confirm the change"] };
/**
 * Where links in emails lead. Nothing happens until the button is pressed, because mail scanners open links on their own
 * and would use them up. It works on any device, not only the one that asked.
 */
export function Confirm() {
  const q = useSearchParams(), router = useRouter(), { land } = useAuth(), link = useRef({ hash: q.get("token_hash") ?? "", type: (q.get("type") ?? "signup").replace(/^email$/, "signup") }), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), s = SAY[link.current.type];
  useEffect(() => { history.replaceState(history.state, "", "/confirm"); }, []);                      // keep the one-time key out of the address bar and history
  if (!s || !link.current.hash) return <div className="mx-auto max-w-lg rounded-3xl border border-line bg-panel p-6"><h1>This link is not complete</h1><p className="mt-2 text-soft">Open it again from the email, or ask for a new one from the sign-in window.</p></div>;
  const go = async () => { setBusy(true); setError(null); try { const r = await call<{ said: "done" | "newpassword" | "email" | "halfway" }>("/api/auth", { action: "confirm", type: link.current.type, token_hash: link.current.hash }); router.replace(r.said === "email" || r.said === "halfway" ? "/account/settings" : "/"); await land(r.said); } catch (e) { setError((e as Error).message); setBusy(false); } };
  return <div className="mx-auto max-w-lg rounded-3xl border border-line bg-panel p-6 sm:p-8"><h1>{s[0]}</h1><p className="mt-2 mb-6 text-lg text-soft">{s[1]}</p><Problem>{error}</Problem><button type="button" disabled={busy} onClick={() => void go()} className={`${main} mt-4 w-full`}>{busy && <Spin />}{s[2]}</button></div>;
}
