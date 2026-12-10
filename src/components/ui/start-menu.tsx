import { BOSS_IDS, BOSSES } from '@/constants/bosses'
import { publicUrl } from '@/lib/public-url'
import type { BossId } from '@/types/boss'

const chevronSrc = publicUrl('/assets/img/shevron_gold.svg')

interface StartMenuProps {
  startSel: number
  onSelectChange: (sel: number) => void
  onContinue: () => void
}

export function StartMenu({ startSel, onSelectChange, onContinue }: StartMenuProps) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07090d]/90">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl border border-[#1e2733] bg-[#0a0e14] p-8 text-center shadow-2xl">
        <img
          src={chevronSrc}
          alt=""
          className="mx-auto mb-4 h-20 opacity-80"
        />
        <p className="mono text-xs tracking-[0.3em] text-[#f39200]">SKY SOVEREIGN</p>
        <h1 className="mt-2 text-3xl font-bold text-white">3D OPERATIONS</h1>
        <p className="mt-2 text-sm text-slate-400">
          FPV drone bomber. Drop rugby-ball munitions on Iron Grid targets.
        </p>

        <div className="mt-6 flex flex-col gap-2">
          {START_OPTIONS.map((option, i) => (
            <button
              key={option.label}
              type="button"
              onClick={() => onSelectChange(i)}
              className={`mono rounded-lg border px-4 py-3 text-left text-sm transition ${
                startSel === i
                  ? 'border-[#f39200] bg-[#f39200]/10 text-[#f39200]'
                  : 'border-[#1e2733] text-slate-400 hover:border-slate-600'
              }`}
            >
              {option.label}
              {option.hint && <span className="mt-1 block text-[10px] text-slate-500">{option.hint}</span>}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="mono mt-6 w-full rounded-lg bg-[#f39200] px-4 py-3 font-semibold text-black transition hover:bg-[#ffb347]"
        >
          SELECT DIFFICULTY
        </button>

        <p className="mono mt-4 text-xs text-slate-500">
          ↑/↓ forward & back · ←/→ turn (360°) · R/F altitude · SPACE drop · V overhead view
        </p>
      </div>
    </div>
  )
}

interface StartOption {
  label: string
  hint?: string
  /** Set on entries that skip straight to that boss. */
  bossId: BossId | null
}

/** The campaign, then one direct entry per boss in the registry. */
export const START_OPTIONS: StartOption[] = [
  { label: 'FULL CAMPAIGN', bossId: null },
  ...BOSS_IDS.map(id => ({ label: `BOSS FIGHT — ${BOSSES[id].name}`, hint: BOSSES[id].tagline, bossId: id })),
]
