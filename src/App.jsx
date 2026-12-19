import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Scoreboard from './pages/Scoreboard'
import { StartLights } from './components/Bits'

// Players only download the scoreboard; staff pages and the big screen load on demand.
const Display = lazy(() => import('./pages/Display'))
const Results = lazy(() => import('./pages/Results'))
const AdminShell = lazy(() => import('./admin/AdminShell'))
const AdminEntries = lazy(() => import('./admin/AdminEntries'))
const AdminData = lazy(() => import('./admin/AdminData'))
const AdminMessages = lazy(() => import('./admin/AdminMessages'))
const AdminEvents = lazy(() => import('./admin/AdminEvents'))

// One event's board. The key starts fresh when moving between events.
function EventBoard() {
  const { id } = useParams()
  return <Scoreboard key={id} eventId={id} />
}

export default function App() {
  return (
    <Suspense fallback={<StartLights label="Loading" />}>
      <Routes>
        <Route path="/" element={<Scoreboard />} />
        <Route path="/results" element={<Results />} />
        <Route path="/event/:id" element={<EventBoard />} />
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
