import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';

export function ProgressRing({
  value,
  max,
  size = 56,
  stroke = 4,
  label,
  sublabel,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
}) {
  const safeMax = Math.max(1, max);
  const ratio = Math.max(0, Math.min(1, value / safeMax));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - ratio);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-black/10 dark:text-white/10"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#C8A96A"
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      {(label || sublabel) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
          {label && <span className="text-xs font-semibold tabular-nums">{label}</span>}
          {sublabel && <span className="text-[10px] text-[var(--ink-muted)] mt-0.5">{sublabel}</span>}
        </div>
      )}
    </div>
  );
}

export function BrandEmblem({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <rect
        x="8"
        y="8"
        width="24"
        height="24"
        rx="2"
        stroke="#C8A96A"
        strokeWidth="1.5"
        transform="rotate(45 20 20)"
      />
      <rect
        x="8"
        y="8"
        width="24"
        height="24"
        rx="2"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="1.2"
      />
      <circle cx="20" cy="20" r="4.5" stroke="#C8A96A" strokeWidth="1.5" />
    </svg>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F4C3A] via-[#0B2D23] to-[#080B0A] text-[#E6D5B0] p-6 text-center ${className}`}
      >
        <BrandEmblem className="w-10 h-10 mb-3 opacity-80" />
        {fallbackTitle && <span className="font-display text-lg tracking-wide">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function playTasbihTone(enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
  } catch {
    // ignore audio block
  }
}

export function speakTurkish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'tr-TR';
  utter.rate = 0.94;
  window.speechSynthesis.speak(utter);
}

export function speakArabicOrFallback(arabic: string, turkishName: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const voices = window.speechSynthesis.getVoices();
  const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
  const utter = new SpeechSynthesisUtterance(arVoice ? arabic : turkishName);
  utter.lang = arVoice ? 'ar-SA' : 'tr-TR';
  utter.rate = 0.86;
  window.speechSynthesis.speak(utter);
}

export interface ShareCardPayload {
  kindLabel: string;
  arabic?: string;
  text: string;
  source: string;
}

export function ShareCardModal({
  payload,
  onClose,
}: {
  payload: ShareCardPayload | null;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [palette, setPalette] = useState<'emerald' | 'obsidian' | 'sand'>('emerald');
  const [fontStyle, setFontStyle] = useState<'serif' | 'sans'>('serif');

  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 900;
    const h = 900;
    canvas.width = w;
    canvas.height = h;

    const bgColors = {
      emerald: ['#0D3529', '#071B15'],
      obsidian: ['#121614', '#060807'],
      sand: ['#F7F1E5', '#E8DEC9'],
    }[palette];
    const inkColor = palette === 'sand' ? '#17211D' : '#F2EFE9';
    const goldColor = palette === 'sand' ? '#8C6A2B' : '#C8A96A';
    const mutedColor = palette === 'sand' ? '#58625D' : '#9AA59F';

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bgColors[0]);
    grad.addColorStop(1, bgColors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Refined inner geometric frame
    ctx.strokeStyle = goldColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, w - 96, h - 96);
    ctx.strokeStyle = `${goldColor}55`;
    ctx.lineWidth = 1;
    ctx.strokeRect(62, 62, w - 124, h - 124);

    // Kind label
    ctx.fillStyle = goldColor;
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(payload.kindLabel, w / 2, 138);

    // Arabic line if available
    let yCursor = 250;
    if (payload.arabic) {
      ctx.fillStyle = inkColor;
      ctx.font = '400 42px "Amiri", serif';
      const arWords = payload.arabic.split(' ');
      let arLine = '';
      const maxWidth = w - 190;
      for (const word of arWords) {
        const test = arLine ? `${arLine} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && arLine) {
          ctx.fillText(arLine, w / 2, yCursor);
          arLine = word;
          yCursor += 68;
        } else {
          arLine = test;
        }
      }
      if (arLine) ctx.fillText(arLine, w / 2, yCursor);
      yCursor += 86;
    }

    // Divider line
    ctx.strokeStyle = `${goldColor}66`;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 80, yCursor - 28);
    ctx.lineTo(w / 2 + 80, yCursor - 28);
    ctx.stroke();

    // Turkish translation wrapped
    ctx.fillStyle = inkColor;
    ctx.font =
      fontStyle === 'serif'
        ? '500 30px "Cormorant Garamond", Georgia, serif'
        : '500 24px "Plus Jakarta Sans", sans-serif';
    const words = payload.text.split(' ');
    let line = '';
    const maxW = w - 190;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, w / 2, yCursor + 20);
        line = word;
        yCursor += 46;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, w / 2, yCursor + 20);
      yCursor += 64;
    }

    // Source
    ctx.fillStyle = goldColor;
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(payload.source, w / 2, Math.max(yCursor + 34, 700));

    // Watermark brand
    ctx.fillStyle = mutedColor;
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Gönüllere Şifa · Dijital İslami Külliye', w / 2, 812);
  }, [payload, palette, fontStyle]);

  if (!payload) return null;

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `gonullere-sifa-${Date.now()}.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Paylaşım kartı tasarımı"
    >
      <div className="surface-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-2xl font-semibold">Paylaşım Kartı Tasarla</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full aspect-square rounded-xl border border-[var(--border-hairline)] mb-4"
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg surface-elevated">
              {(['emerald', 'obsidian', 'sand'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPalette(p)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    palette === p
                      ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {p === 'emerald' ? 'Zümrüt' : p === 'obsidian' ? 'Obsidyen' : 'Kum Beji'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg surface-elevated">
              {(['serif', 'sans'] as const).map((fs) => (
                <button
                  key={fs}
                  type="button"
                  onClick={() => setFontStyle(fs)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    fontStyle === fs
                      ? 'bg-[#0F4C3A] text-[#F2EFE9]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {fs === 'serif' ? 'Serif' : 'Sans'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#080B0A] text-sm font-semibold hover:bg-[#D8BC83] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            PNG İndir
          </button>
        </div>
      </div>
    </div>
  );
}
