import {useEffect, useRef, useState} from 'react';
import {Eye, Moon, Sun, Type} from 'lucide-react';
import {useTheme, type EyeCareLevel, type ThemeMode} from '../context/ThemeContext';

const MODE_OPTIONS: {id: ThemeMode; label: string; icon: typeof Sun}[] = [
  {id: 'light', label: 'Light', icon: Sun},
  {id: 'eyecare', label: 'Eye Care', icon: Eye},
  {id: 'dark', label: 'Dark', icon: Moon},
];

const LEVEL_OPTIONS: {id: EyeCareLevel; label: string}[] = [
  {id: 'soft', label: 'Soft'},
  {id: 'warm', label: 'Warm'},
  {id: 'night', label: 'Night Read'},
];

export function ThemeToggle() {
  const {mode, eyeCareLevel, largeText, setMode, setEyeCareLevel, setLargeText} = useTheme();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const ActiveIcon = mode === 'dark' ? Moon : mode === 'eyecare' ? Eye : Sun;
  const activeLabel = mode === 'dark' ? 'Dark' : mode === 'eyecare' ? 'Eye Care' : 'Light';

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Display mode: ${activeLabel}. Click to change`}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-canvas px-2.5 text-xs font-semibold text-zmc-ink transition-colors hover:border-zmc-orange cursor-pointer"
      >
        <ActiveIcon className="h-4 w-4 text-zmc-orange" aria-hidden="true" />
        <span className="hidden sm:inline">{activeLabel}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-xl border border-zmc-line bg-zmc-surface p-3.5 shadow-xl z-50">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-zmc-ink-muted">
            Display &amp; Comfort
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'border-zmc-orange bg-zmc-orange-soft text-zmc-orange'
                      : 'border-zmc-line bg-zmc-canvas text-zmc-ink-secondary hover:border-zmc-orange'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {mode === 'eyecare' && (
            <div className="mt-3 pt-3 border-t border-zmc-line">
              <div className="text-[11px] font-semibold text-zmc-ink-secondary">
                Eye Care Warmth
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {LEVEL_OPTIONS.map((lvl) => {
                  const selected = eyeCareLevel === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setEyeCareLevel(lvl.id)}
                      className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-zmc-green bg-zmc-green-soft text-zmc-green'
                          : 'border-zmc-line bg-zmc-canvas text-zmc-ink-secondary hover:border-zmc-green'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setLargeText(!largeText)}
            className={`mt-3 flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              largeText
                ? 'border-zmc-green bg-zmc-green-soft text-zmc-green'
                : 'border-zmc-line bg-zmc-canvas text-zmc-ink-secondary hover:border-zmc-ink'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              Comfort Text Size
            </span>
            <span className="font-mono text-[11px]">{largeText ? 'Large' : 'Normal'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
