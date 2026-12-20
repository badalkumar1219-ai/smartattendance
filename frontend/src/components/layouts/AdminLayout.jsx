import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { LayoutDashboard, Users, GraduationCap, BarChart2, Settings } from 'lucide-react'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import AiChatbotWidget from '../chat/AiChatbotWidget'
import { DemoModeBanner } from '../common/ModeIndicator'

const NAV = [
  { path: '/admin',           label: 'Dashboard', icon: LayoutDashboard, end: true },
  { path: '/admin/students',  label: 'Students',  icon: GraduationCap },
  { path: '/admin/teachers',  label: 'Teachers',  icon: Users },
  { path: '/admin/reports',   label: 'Reports',   icon: BarChart2 },
  { path: '/admin/settings',  label: 'Settings',  icon: Settings },
]

export default function AdminLayout() {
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
