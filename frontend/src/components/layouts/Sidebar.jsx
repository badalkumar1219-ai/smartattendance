import { NavLink, useNavigate } from 'react-router-dom'
import { LogOut, BrainCircuit } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../../context/AuthContext'
import Avatar from '../common/Avatar'

export default function Sidebar({ navItems, accentColor = 'blue' }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <aside className="w-60 min-h-screen bg-white border-r border-gray-100 flex flex-col">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-gray-100 flex-shrink-0">
        <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center">
          <BrainCircuit className="w-4.5 h-4.5 text-white" size={18} />
        </div>
        <div>
          <span className="font-bold text-gray-900 text-sm">SmartAttend</span>
          <p className="text-[10px] text-gray-400 leading-tight">AI Attendance System</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => (
          item.divider
            ? <div key={item.id} className="pt-3 pb-1 px-3"><p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">{item.label}</p></div>
            : (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  isActive ? 'sidebar-link-active' : 'sidebar-link-inactive'
                }
              >
                <item.icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            )
        ))}
      </nav>

      {/* User card */}
      <div className="px-3 py-4 border-t border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors">
          <Avatar initials={user?.avatar || 'U'} src={user?.profilePhoto} size="sm" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-900 truncate">{user?.name}</p>
            <p className="text-[10px] text-gray-400 truncate capitalize">{user?.role}</p>
          </div>
          <button
            onClick={handleLogout}
            title="Logout"
            className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  )
}
