import { useState } from 'react'
import clsx from 'clsx'

const colorPalette = [
  'bg-blue-500', 'bg-purple-500', 'bg-green-500',
  'bg-orange-500', 'bg-pink-500', 'bg-teal-500',
]

function getColor(initials = '') {
  if (!initials) return colorPalette[0]
  const idx = initials.charCodeAt(0) % colorPalette.length
  return colorPalette[idx]
}

export default function Avatar({ initials, src, alt = 'Profile photo', size = 'md', className }) {
  const [imgError, setImgError] = useState(false)
  const sizeMap = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-9 h-9 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-xl',
  }

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={alt}
        onError={() => setImgError(true)}
        className={clsx(
          'rounded-full object-cover flex-shrink-0 border border-gray-200 bg-gray-100',
          sizeMap[size] || sizeMap.md,
          className
        )}
      />
    )
  }

  return (
    <div
      className={clsx(
        'rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0',
        sizeMap[size] || sizeMap.md,
        getColor(initials),
        className
      )}
    >
      {initials}
    </div>
  )
}
