import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { LayoutDashboard, BookOpen, CalendarCheck, BarChart2 } from 'lucide-react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import AiChatbotWidget from '../chat/AiChatbotWidget'
import { DemoModeBanner } from '../common/ModeIndicator'

const NAV = [
  { path: '/teacher',            label: 'Dashboard', icon: LayoutDashboard, end: true },
  { path: '/teacher/classes',    label: 'My Classes', icon: BookOpen },
  { path: '/teacher/attendance', label: 'Take Attendance', icon: CalendarCheck },
  { path: '/teacher/reports',    label: 'Reports',   icon: BarChart2 },
]

export default function TeacherLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      <div className={`fixed lg:static inset-y-0 left-0 z-40 transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <Sidebar navItems={NAV} />
      </div>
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
