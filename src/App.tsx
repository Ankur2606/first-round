import { NavLink, Route, Routes, Link } from 'react-router-dom'
import Desk from './pages/Desk'
import RolePage from './pages/RolePage'
import HowItWorks from './pages/HowItWorks'

function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group">
      <span className="w-8 h-8 rounded-[9px] bg-brand text-paper flex items-center justify-center font-serif text-[17px] leading-none">1</span>
      {!compact && (
        <span className="font-serif text-[19px] tracking-tight text-ink">First Round</span>
      )}
    </Link>
  )
}

export default function App() {
  return (
    <div className="min-h-full">
      <div className="lg:grid lg:grid-cols-[232px_1fr] min-h-screen">
        <aside className="hidden lg:flex flex-col border-r hairline bg-[#F2F1EC] px-4 py-5 sticky top-0 h-screen">
          <Wordmark />
          <p className="text-[12px] text-muted leading-relaxed mt-3 mb-6 pr-2">
            A hiring desk for busy teams. Post the role, read the batch, keep the evidence.
          </p>
          <nav className="flex flex-col gap-1">
            <NavItem to="/" label="Desk" />
            <NavItem to="/how" label="How it works" />
          </nav>
          <div className="mt-auto text-[11px] text-muted leading-relaxed">
            Built by Bhavya Tomar for the SuperKreatives Buildathon.
          </div>
        </aside>

        <div className="flex flex-col min-w-0">
          <header className="lg:hidden sticky top-0 z-30 bg-[#F7F6F2]/90 backdrop-blur border-b hairline px-4 h-14 flex items-center justify-between">
            <Wordmark />
            <div className="flex items-center gap-1">
              <NavLink to="/" className={({ isActive }) => `btn btn-quiet !px-2.5 !py-1.5 !text-[13px] ${isActive ? 'text-ink' : ''}`}>Desk</NavLink>
              <NavLink to="/how" className={({ isActive }) => `btn btn-quiet !px-2.5 !py-1.5 !text-[13px] ${isActive ? 'text-ink' : ''}`}>How</NavLink>
            </div>
          </header>
          <main className="flex-1 min-w-0">
            <Routes>
              <Route path="/" element={<Desk />} />
              <Route path="/role/:id" element={<RolePage />} />
              <Route path="/how" element={<HowItWorks />} />
              <Route path="*" element={<Desk />} />
            </Routes>
          </main>
        </div>
      </div>
    </div>
  )
}

function NavItem({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `px-3 py-2 rounded-lg text-[14px] transition-colors ${isActive ? 'bg-white border hairline text-ink font-medium' : 'text-muted hover:text-ink'}`
      }
    >
      {label}
    </NavLink>
  )
}
