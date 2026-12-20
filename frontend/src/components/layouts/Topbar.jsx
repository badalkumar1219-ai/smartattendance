import { Bell, Search, Menu } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import Avatar from '../common/Avatar'
import { ModeBadge } from '../common/ModeIndicator'

export default function Topbar({ onMenuClick, title }) {
  const { user } = useAuth()
  const [showNotif, setShowNotif] = useState(false)

  return (
    <header className="h-16 bg-white border-b border-gray-100 flex items-center px-6 gap-4 flex-shrink-0">
      <button
        onClick={onMenuClick}
        className="lg:hidden p-2 rounded-lg hover:bg-gray-100 text-gray-500"
      >
        <Menu size={20} />
      </button>

      {/* Search */}
      <div className="flex-1 max-w-xs">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <ModeBadge className="hidden md:inline-flex" />

        {/* Notification bell */}
        <div className="relative">
          <button
            onClick={() => setShowNotif(v => !v)}
            className="relative p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <Bell size={18} />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border border-white" />
          </button>
          {showNotif && (
            <div className="absolute right-0 top-11 w-72 card shadow-lg z-50 py-2">
              <p className="text-xs font-semibold text-gray-500 px-4 pb-2 border-b border-gray-100">Notifications</p>
              {[
                { text: 'Attendance marked successfully', time: 'Just now', dot: 'bg-green-500' },
                { text: 'OS class attendance below 75%', time: '1 hr ago', dot: 'bg-yellow-500' },
                { text: 'Monthly report is ready', time: 'Yesterday', dot: 'bg-blue-500' },
              ].map((n, i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 cursor-pointer">
                  <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${n.dot}`} />
                  <div>
                    <p className="text-xs text-gray-800">{n.text}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">{n.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-6 bg-gray-200" />
        <div className="flex items-center gap-2.5">
          <Avatar initials={user?.avatar || 'U'} src={user?.profilePhoto} size="sm" />
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-gray-900 leading-tight">{user?.name}</p>
            <p className="text-[10px] text-gray-400 capitalize">{user?.role}</p>
          </div>
        </div>
      </div>
    </header>
  )
}
