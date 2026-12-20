import clsx from 'clsx'

export default function StatCard({ icon: Icon, label, value, sub, color = 'blue', trend }) {
  const colorMap = {
    blue:   { bg: 'bg-blue-50',   icon: 'text-blue-600',   ring: 'ring-blue-100' },
    green:  { bg: 'bg-green-50',  icon: 'text-green-600',  ring: 'ring-green-100' },
    yellow: { bg: 'bg-yellow-50', icon: 'text-yellow-600', ring: 'ring-yellow-100' },
    red:    { bg: 'bg-red-50',    icon: 'text-red-600',    ring: 'ring-red-100' },
    purple: { bg: 'bg-purple-50', icon: 'text-purple-600', ring: 'ring-purple-100' },
  }
  const c = colorMap[color] || colorMap.blue

  return (
    <div className="stat-card hover:shadow-card-hover transition-shadow">
      <div className={clsx('p-2.5 rounded-xl ring-1', c.bg, c.ring)}>
        <Icon className={clsx('w-5 h-5', c.icon)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-gray-500 truncate">{label}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
        {(sub || trend !== undefined) && (
          <p className="text-xs text-gray-500 mt-0.5">
            {trend !== undefined && (
              <span className={clsx('font-medium mr-1', trend >= 0 ? 'text-green-600' : 'text-red-500')}>
                {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
              </span>
            )}
            {sub}
          </p>
        )}
      </div>
    </div>
  )
}
