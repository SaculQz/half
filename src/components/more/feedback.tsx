"use client";
import { useState } from "react";
import { main as mainButton } from "../auth/fields";
const field = "mt-1 block w-full rounded-xl border border-line bg-night px-4 py-3 text-[16px] text-ink";
import { Segmented } from "../ui";

const KINDS = { problem: "Something is wrong", idea: "An idea" } as const;
export function Feedback({ repo, email }: { repo: string | null; email: string | null }) {
  const [kind, setKind] = useState<keyof typeof KINDS>("problem"), [text, setText] = useState("");
  const body = text.trim(), title = `${KINDS[kind]}: ${body.split("\n")[0].slice(0, 70)}`;
  const go = email ? `mailto:${email}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}` : `https://github.com/${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="max-w-2xl rounded-3xl border border-line bg-panel p-5">
      <Segmented label="Kind of feedback" value={kind} onChange={setKind} options={(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => ({ value: k, label: KINDS[k] }))} />
      <label className="mt-4 block text-[15px] text-soft">{kind === "problem" ? "What happened, and on which page?" : "What would you like to see?"}<textarea rows={4} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} className={field} /></label>
      <p className="mt-3 text-[15px] text-soft">{email ? "This opens in your email app, ready to send." : "This opens as a post on GitHub, where you press the button to send it. You need a free GitHub account, and anyone can read it, so leave out private details."}</p>
      {body.length < 5 ? <button type="button" disabled className={`${mainButton} mt-4 opacity-50`}>{email ? "Write the email" : "Continue on GitHub"}</button> : <a href={go} target={email ? undefined : "_blank"} rel="noreferrer" className={`${mainButton} mt-4 inline-block`}>{email ? "Write the email" : "Continue on GitHub"}</a>}
    </div>
  );
}
