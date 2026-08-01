import { Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { getToken } from './lib/api'
import Login from './pages/Login'
import Layout from './pages/Layout'
import ResourceTable from './pages/ResourceTable'
import ApiDocs from './pages/ApiDocs'

function Protected({ children }: { children: React.ReactNode }) {
  if (!getToken()) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index element={<Navigate to="/countries" replace />} />
        <Route path=":resource" element={<ResourceTable />} />
        <Route path="docs" element={<ApiDocs />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    <Toaster richColors position="top-center" />
    </>
  )
}
