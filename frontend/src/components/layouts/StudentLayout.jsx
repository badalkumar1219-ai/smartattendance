import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { LayoutDashboard, CalendarCheck, History, UserCircle } from 'lucide-react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import AiChatbotWidget from '../chat/AiChatbotWidget'
import { DemoModeBanner } from '../common/ModeIndicator'

const NAV = [
  { path: '/student',            label: 'Dashboard',  icon: LayoutDashboard, end: true },
  { path: '/student/attendance', label: 'Attendance', icon: CalendarCheck },
  { path: '/student/history',    label: 'History',    icon: History },
  { path: '/student/profile',    label: 'Profile',    icon: UserCircle },
]

export default function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      {/* Sidebar */}
      <div className={`fixed lg:static inset-y-0 left-0 z-40 transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <Sidebar navItems={NAV} />
      </div>
      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <DemoModeBanner />
        <Topbar onMenuClick={() => setSidebarOpen(v => !v)} />
        <main className="flex-1 overflow-y-auto p-6 page-enter">
          <Outlet />
        </main>
      </div>
      <AiChatbotWidget />
    </div>
  )
}
