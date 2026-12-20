import { FlaskConical, ShieldCheck } from 'lucide-react'
import clsx from 'clsx'
import { useMode } from '../../context/ModeContext'

export function ModeBadge({ className }) {
  const { isDemo, awsEnabled, loadingMode } = useMode()

  if (loadingMode) {
    return (
      <span className={clsx('badge-gray text-[11px]', className)}>
        Checking mode…
      </span>
    )
  }

  if (isDemo) {
    return (
      <span
        title="Demo Mode uses isolated sample presentation data only."
        className={clsx(
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300',
          className
        )}
      >
        <FlaskConical size={12} />
        DEMO MODE · Sample Data
      </span>
    )
  }

  return (
    <span
      title={
        awsEnabled
          ? 'Real-Time Mode connected to backend database and AWS services.'
          : 'Real-Time Mode connected to real backend APIs and database.'
      }
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300',
        className
      )}
    >
      <ShieldCheck size={12} />
      {awsEnabled ? 'REAL-TIME · DB & AWS' : 'REAL-TIME · Database'}
    </span>
  )
}

export function DemoModeBanner() {
  const { isDemo } = useMode()
  if (!isDemo) return null

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-900 flex-shrink-0">
      <div className="flex items-center gap-2">
        <FlaskConical size={14} className="text-amber-600 flex-shrink-0" />
        <span>
          <strong className="font-semibold">Demo Mode Active:</strong> Displaying sample
          presentation data. Live database records and AWS services are strictly isolated.
        </span>
      </div>
      <span className="hidden sm:inline text-[11px] font-medium text-amber-700">
        Config via Admin Settings or APP_MODE
      </span>
    </div>
  )
}
