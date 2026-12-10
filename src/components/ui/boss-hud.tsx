import { useGameStore } from '@/stores/use-game-store'
import { bossSystem } from '@/systems/bosses'
import type { BossGauge } from '@/types/boss'

/** Boss readout. It draws whatever the active boss system describes, so it fits every boss. */
export function BossHud() {
  const boss = useGameStore(s => s.boss)
  const frame = useGameStore(s => s.frame)
  if (!boss || boss.dead) return null

  const info = bossSystem(boss.kind).hud(boss, frame)

  return (
    <div className="absolute left-1/2 top-[4.75rem] flex w-[min(92%,30rem)] -translate-x-1/2 flex-col items-center gap-1.5">
      <div className="flex w-full items-center justify-between gap-3 rounded bg-black/55 px-3 py-1.5">
        <p className="mono text-xs font-bold tracking-[0.2em] text-[#f39200]">{info.name}</p>
        <div className="flex items-center gap-1.5" aria-label={`${info.pipsLabel} ${info.pips} of ${info.pipsMax}`}>
          <p className="mono text-[10px] text-slate-400">{info.pipsLabel}</p>
          {Array.from({ length: info.pipsMax }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-5 rounded-sm ${i < info.pips ? 'bg-[#ff5a1f]' : 'bg-[#1e2733]'}`}
            />
          ))}
        </div>
      </div>

      <div className="flex w-full gap-1.5">
        {info.gauges.map(gauge => <Gauge key={gauge.label} gauge={gauge} />)}
      </div>

      {info.alert && (
        <div className="w-full overflow-hidden rounded bg-black/70">
          <p className="mono animate-pulse px-3 pt-1 text-center text-xs font-bold text-[#ffcf5a]">{info.alert.text}</p>
          <div className="mt-1 h-1 bg-[#ff5a1f]" style={{ width: `${Math.round(info.alert.value * 100)}%` }} />
        </div>
      )}
      {!info.alert && info.callout && (
        <p className="mono rounded bg-black/60 px-3 py-1 text-center text-[11px] text-slate-200">{info.callout}</p>
      )}
    </div>
  )
}

function Gauge({ gauge }: { gauge: BossGauge }) {
  return (
    <div className="flex-1 rounded bg-black/55 px-2 py-1">
      <div className="flex items-baseline justify-between gap-2">
        <p className="mono text-[10px] text-slate-400">{gauge.label}</p>
        <p className={`mono text-[10px] font-bold ${TONE_TEXT[gauge.tone]}`}>{gauge.text}</p>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-[#1e2733]">
        <div className={`h-full ${TONE_FILL[gauge.tone]}`} style={{ width: `${Math.round(gauge.value * 100)}%` }} />
      </div>
    </div>
  )
}

const TONE_TEXT: Record<BossGauge['tone'], string> = {
  ok: 'text-slate-200',
  warn: 'text-amber-300',
  danger: 'text-red-400',
}

const TONE_FILL: Record<BossGauge['tone'], string> = {
  ok: 'bg-slate-400',
  warn: 'bg-amber-400',
  danger: 'bg-red-500',
}
