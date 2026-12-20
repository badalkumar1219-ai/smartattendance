import clsx from 'clsx'

const variants = {
  present: 'badge-green',
  absent:  'badge-red',
  late:    'badge-yellow',
  active:  'badge-green',
  'at-risk': 'badge-red',
  inactive:'badge-gray',
  info:    'badge-blue',
  warning: 'badge-yellow',
  success: 'badge-green',
}

export default function Badge({ status, label, className }) {
  const cls = variants[status] || 'badge-gray'
  return (
    <span className={clsx(cls, className)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70 inline-block" />
      {label || status}
    </span>
  )
}
