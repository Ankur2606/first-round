import React, { useState } from 'react'

export function ScoreRing({ value, size = 56, label }: { value: number; size?: number; label?: string }) {
  const stroke = size >= 52 ? 5 : 4
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value))
  const tone = pct >= 80 ? '#1C7A4D' : pct >= 64 ? '#2F6F4E' : pct >= 46 ? '#A86A15' : '#9C3B2E'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EDEAE3" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={stroke}
          strokeDasharray={`${(pct / 100) * c} ${c}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 600ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tnum font-semibold leading-none" style={{ fontSize: size * 0.32 }}>{Math.round(value)}</span>
        {label ? <span className="text-[9px] uppercase tracking-wide text-muted mt-0.5">{label}</span> : null}
      </div>
    </div>
  )
}

const VERDICT: Record<string, { label: string; cls: string }> = {
  strong: { label: 'Strong yes', cls: 'bg-[#E7F2EA] text-[#1C7A4D] border-[#CBE3D3]' },
  yes: { label: 'First call', cls: 'bg-[#EDF4EE] text-[#2F6F4E] border-[#D5E6D8]' },
  maybe: { label: 'Maybe', cls: 'bg-[#FBF1DE] text-[#8A5A12] border-[#EFDCB8]' },
  no: { label: 'Not now', cls: 'bg-[#F8E9E6] text-[#8F3529] border-[#EED2CC]' },
}

export function VerdictPill({ verdict, small }: { verdict: string; small?: boolean }) {
  const v = VERDICT[verdict] || VERDICT.maybe
  return (
    <span className={`inline-flex items-center rounded-full border font-medium ${v.cls} ${small ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1'}`}>
      {v.label}
    </span>
  )
}

const STATUS: Record<string, { label: string; cls: string }> = {
  strong: { label: 'Strong', cls: 'bg-[#E7F2EA] text-[#1C7A4D]' },
  meets: { label: 'Meets', cls: 'bg-[#EDF4EE] text-[#2F6F4E]' },
  partial: { label: 'Partial', cls: 'bg-[#FBF1DE] text-[#8A5A12]' },
  missing: { label: 'Missing', cls: 'bg-[#F8E9E6] text-[#8F3529]' },
  not_evidenced: { label: 'Not shown', cls: 'bg-[#F1EFEA] text-[#6C7076]' },
}

export function StatusChip({ status }: { status: string }) {
  const s = STATUS[status] || STATUS.not_evidenced
  return <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
}

export function Bar({ value, tone = '#1D4B3C', height = 6 }: { value: number; tone?: string; height?: number }) {
  return (
    <div className="w-full rounded-full bg-[#EDEAE3] overflow-hidden" style={{ height }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: tone }} />
    </div>
  )
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span
      className="inline-block rounded-full border-2 border-current border-t-transparent animate-spin align-[-2px]"
      style={{ width: size, height: size, opacity: 0.6 }}
    />
  )
}

export function CopyButton({ text, label = 'Copy', className = '' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className={`btn btn-ghost !py-1.5 !px-2.5 !text-xs ${className}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          const el = document.createElement('textarea')
          el.value = text
          document.body.appendChild(el)
          el.select()
          document.execCommand('copy')
          el.remove()
        }
        setDone(true)
        setTimeout(() => setDone(false), 1600)
      }}
      type="button"
    >
      {done ? 'Copied' : label}
    </button>
  )
}

export function Modal({ open, onClose, children, title, wide }: { open: boolean; onClose: () => void; children: React.ReactNode; title?: string; wide?: boolean }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#15171C]/40" onClick={onClose} />
      <div className={`relative bg-surface rounded-2xl border hairline shadow-card w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[85vh] overflow-auto scroll-thin fade-up`}>
        <div className="flex items-center justify-between px-5 py-4 border-b hairline sticky top-0 bg-surface z-10">
          <h3 className="font-medium">{title}</h3>
          <button className="btn btn-quiet !px-2 !py-1" onClick={onClose} type="button">Close</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="text-center py-10 px-6">
      <h3 className="font-serif text-xl mb-2">{title}</h3>
      <div className="text-sm text-muted max-w-md mx-auto leading-relaxed">{children}</div>
    </div>
  )
}
