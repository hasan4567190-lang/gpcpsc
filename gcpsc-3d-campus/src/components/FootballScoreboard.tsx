import { RotateCcw } from 'lucide-react';
import type { FootballScoreState, Language } from '../types/campus';

interface FootballScoreboardProps {
  score: FootballScoreState;
  lang: Language;
  dark: boolean;
  onFocusField: () => void;
  onResetMatch: () => void;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function FootballScoreboard({
  score,
  lang,
  dark,
  onFocusField,
  onResetMatch,
}: FootballScoreboardProps) {
  const surfaceCls = dark
    ? 'bg-slate-950/92 text-slate-50 border-white/12'
    : 'bg-white/92 text-slate-900 border-slate-900/10';
  const mutedCls = dark ? 'text-slate-400' : 'text-slate-500';
  const dividerCls = dark ? 'bg-white/12' : 'bg-slate-900/12';

  const halfLabel =
    score.half === '1H'
      ? lang === 'bn'
        ? '১ম'
        : '1H'
      : score.half === '2H'
        ? lang === 'bn'
          ? '২য়'
          : '2H'
        : score.half === 'HT'
          ? lang === 'bn'
            ? 'বিরতি'
            : 'HT'
          : lang === 'bn'
            ? 'শেষ'
            : 'FT';

  let eventText: string | null = null;
  let eventColorCls = dark ? 'text-amber-300' : 'text-amber-700';
  if (score.event) {
    const teamBn = score.event.team === 0 ? 'লাল' : 'নীল';
    const teamEn = score.event.team === 0 ? 'Red' : 'Blue';
    if (score.event.kind === 'goal') {
      const num = score.event.shirtNumber ?? 9;
      eventText = lang === 'bn' ? `গোল! ${teamBn} #${num}` : `Goal! ${teamEn} #${num}`;
      eventColorCls =
        score.event.team === 0
          ? dark
            ? 'text-red-400'
            : 'text-red-700'
          : dark
            ? 'text-blue-400'
            : 'text-blue-700';
    } else if (score.event.kind === 'save') {
      eventText = lang === 'bn' ? `দারুণ সেভ · ${teamBn}` : `Great save · ${teamEn}`;
    } else if (score.event.kind === 'corner') {
      eventText = lang === 'bn' ? `কর্নার · ${teamBn}` : `Corner · ${teamEn}`;
    } else if (score.event.kind === 'halftime') {
      eventText = lang === 'bn' ? 'প্রথমার্ধ শেষ' : 'Half time';
    } else if (score.event.kind === 'fulltime') {
      eventText =
        score.red > score.blue
          ? lang === 'bn'
            ? 'ম্যাচ শেষ · লাল জয়ী'
            : 'Full time · Red wins'
          : score.blue > score.red
            ? lang === 'bn'
              ? 'ম্যাচ শেষ · নীল জয়ী'
              : 'Full time · Blue wins'
            : lang === 'bn'
              ? 'ম্যাচ শেষ · ড্র'
              : 'Full time · Draw';
    }
  }

  return (
    <aside
      aria-label={lang === 'bn' ? 'ফুটবল স্কোরবোর্ড' : 'Football Scoreboard'}
      className="pointer-events-none fixed top-[84px] left-4 z-10 max-w-[calc(100vw-2rem)] sm:top-[88px] md:top-4 md:right-4 md:left-auto"
    >
      <div
        className={`pointer-events-auto rounded-xl border shadow-sm transition-colors ${surfaceCls}`}
      >
        <div className="flex items-center gap-1 pr-1.5 pl-1">
          <button
            type="button"
            onClick={onFocusField}
            title={lang === 'bn' ? 'ফুটবল মাঠে যান' : 'View football field'}
            className={`flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1b4332] ${
              dark ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100/90'
            }`}
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-tight sm:text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-[#c92a2a]" aria-hidden="true" />
              <span>{lang === 'bn' ? 'লাল' : 'RED'}</span>
            </span>

            <span className="flex items-baseline gap-1 font-mono text-base font-bold tabular-nums sm:text-lg">
              <span>{score.red}</span>
              <span className={`text-xs font-medium ${mutedCls}`} aria-hidden="true">
                –
              </span>
              <span>{score.blue}</span>
            </span>

            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-tight sm:text-sm">
              <span>{lang === 'bn' ? 'নীল' : 'BLUE'}</span>
              <span className="h-2.5 w-2.5 shrink-0 rounded-xs bg-[#1c5ec4]" aria-hidden="true" />
            </span>

            <span className={`h-4 w-px shrink-0 ${dividerCls}`} aria-hidden="true" />

            <span className={`flex items-center gap-1 text-xs font-medium tabular-nums ${mutedCls}`}>
              <span>{halfLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{formatClock(score.clockSeconds)}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onResetMatch}
            aria-label={lang === 'bn' ? 'ম্যাচ রিসেট করুন' : 'Reset match'}
            title={lang === 'bn' ? 'ম্যাচ নতুন করে শুরু করুন' : 'Reset match'}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1b4332] ${
              dark ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {eventText && (
          <div
            aria-live="polite"
            className={`border-t px-3.5 py-1 text-center text-[11px] font-semibold tracking-tight ${
              dark ? 'border-white/10' : 'border-slate-900/8'
            } ${eventColorCls}`}
          >
            {eventText}
          </div>
        )}
      </div>
    </aside>
  );
}
