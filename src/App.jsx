import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Scoreboard from './pages/Scoreboard'
import { StartLights } from './components/Bits'

// Players only download the scoreboard; staff pages and the big screen load on demand.
const Display = lazy(() => import('./pages/Display'))
const AdminShell = lazy(() => import('./admin/AdminShell'))
const AdminEntries = lazy(() => import('./admin/AdminEntries'))
const AdminData = lazy(() => import('./admin/AdminData'))
const AdminMessages = lazy(() => import('./admin/AdminMessages'))
const AdminEvents = lazy(() => import('./admin/AdminEvents'))

export default function App() {
  return (
    <Suspense fallback={<StartLights label="Loading" />}>
      <Routes>
        <Route path="/" element={<Scoreboard />} />
        <Route path="/display" element={<Display />} />
        <Route path="/admin" element={<AdminShell />}>
          <Route index element={<AdminEntries />} />
          <Route path="data" element={<AdminData />} />
          <Route path="events" element={<AdminEvents />} />
          <Route path="messages" element={<AdminMessages />} />
        </Route>
        <Route path="/edit" element={<Navigate to="/admin" replace />} />
        <Route path="/data" element={<Navigate to="/admin/data" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
