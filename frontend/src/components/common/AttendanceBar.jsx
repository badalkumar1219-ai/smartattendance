import clsx from 'clsx'

export default function AttendanceBar({ percent, showLabel = true, height = 'h-2' }) {
  const color = percent >= 85 ? 'bg-green-500' : percent >= 75 ? 'bg-yellow-500' : 'bg-red-500'
  return (
    <div className="flex items-center gap-3">
      <div className={clsx('flex-1 bg-gray-100 rounded-full overflow-hidden', height)}>
        <div
          className={clsx('h-full rounded-full transition-all duration-500', color)}
          style={{ width: `${percent}%` }}
        />
      </div>
      {showLabel && (
        <span className={clsx('text-xs font-semibold w-9 text-right',
          percent >= 85 ? 'text-green-600' : percent >= 75 ? 'text-yellow-600' : 'text-red-600'
        )}>
          {percent}%
        </span>
      )}
    </div>
  )
}
