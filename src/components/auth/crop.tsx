"use client";
import { useEffect, useRef, useState } from "react";

const BOX = 256, OUT = 512;
/** Reads a picked file, or says why it cannot be used. */
export function readable(f: File): string | null {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return "Use a JPEG, PNG or WebP picture.";
  return f.size > 15_000_000 ? "That picture is over 15 MB. Use a smaller one." : null;
}
/** Drag to move, slide to zoom. What is inside the circle becomes the picture, made here so the original never leaves the device. */
export function Crop({ file, onDone, onCancel }: { file: File; onDone: (b: Blob) => Promise<void>; onCancel: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null), [bad, setBad] = useState<string | null>(null), [zoom, setZoom] = useState(1), [at, setAt] = useState({ x: 0, y: 0 }), [busy, setBusy] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => (Math.min(i.naturalWidth, i.naturalHeight) < 64 ? setBad("That picture is too small.") : setImg(i)); i.onerror = () => setBad("That file could not be opened as a picture."); i.src = u;
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const base = img ? BOX / Math.min(img.naturalWidth, img.naturalHeight) : 1, k = base * zoom, w = (img?.naturalWidth ?? 0) * k, h = (img?.naturalHeight ?? 0) * k;
  const hold = (x: number, y: number, z = zoom) => { const ww = (img?.naturalWidth ?? 0) * base * z, hh = (img?.naturalHeight ?? 0) * base * z, mx = Math.max(0, (ww - BOX) / 2), my = Math.max(0, (hh - BOX) / 2); return { x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }; };
  const save = async () => {
    if (!img) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas"); c.width = c.height = OUT;
      const g = c.getContext("2d")!, r = OUT / BOX; g.imageSmoothingQuality = "high"; g.fillStyle = "#11142c"; g.fillRect(0, 0, OUT, OUT);
      g.drawImage(img, ((BOX - w) / 2 + at.x) * r, ((BOX - h) / 2 + at.y) * r, w * r, h * r);
      const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.9));
      if (!b) throw new Error("This browser could not prepare the picture.");
      await onDone(b);
    } catch (e) { setBad((e as Error).message); setBusy(false); }
  };
  if (bad) return <div className="rounded-2xl bg-night/60 p-4"><p role="alert" className="font-semibold text-bad">{bad}</p><button type="button" onClick={onCancel} className="link mt-2 min-h-11 font-bold">Pick another</button></div>;
  return (
    <div className="rounded-3xl bg-night/60 p-4 text-center">
      <div tabIndex={0} role="application" aria-label="Position your picture. Drag it, or use the arrow keys." className="relative mx-auto touch-none cursor-grab overflow-hidden rounded-full bg-panel ring-2 ring-white/60 focus-visible:outline-3 focus-visible:outline-blue active:cursor-grabbing" style={{ width: BOX, height: BOX }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX - at.x, y: e.clientY - at.y }; }} onPointerMove={(e) => { if (drag.current) setAt(hold(e.clientX - drag.current.x, e.clientY - drag.current.y)); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (d) { e.preventDefault(); setAt(hold(at.x + d[0], at.y + d[1])); } }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a file from this device */}
        {img && <img src={img.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none select-none" style={{ width: w, height: h, left: (BOX - w) / 2 + at.x, top: (BOX - h) / 2 + at.y }} />}</div>
      <label className="mx-auto mt-4 flex max-w-64 items-center gap-3 text-[14px] text-soft">Zoom<input type="range" min={1} max={4} step={0.02} value={zoom} onChange={(e) => { const z = Number(e.target.value); setZoom(z); setAt(hold((at.x * z) / zoom, (at.y * z) / zoom, z)); }} className="h-11 flex-1 accent-[#4b8bff]" /></label>
      <div className="mt-2 flex justify-center gap-3"><button type="button" disabled={!img || busy} onClick={() => void save()} className="min-h-11 rounded-full bg-blue px-6 font-extrabold text-[#050817] disabled:opacity-60">{busy ? "Uploading…" : "Use this picture"}</button><button type="button" disabled={busy} onClick={onCancel} className="min-h-11 rounded-full bg-raised px-5 font-bold">Cancel</button></div>
    </div>
  );
}
