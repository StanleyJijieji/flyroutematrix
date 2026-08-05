import { Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { getToken } from './lib/api'
import Login from './pages/Login'
import Layout from './pages/Layout'
import ResourceTable from './pages/ResourceTable'
import CountriesPage from './pages/CountriesPage'
import AirportsPage from './pages/AirportsPage'
import AirlinesPage from './pages/AirlinesPage'
import PlanesPage from './pages/PlanesPage'
import ManufacturersPage from './pages/ManufacturersPage'
import RoutesPage from './pages/RoutesPage'
import FlightSchedulesPage from './pages/FlightSchedulesPage'
import SparrowDashboard from './pages/SparrowDashboard'
import RouteMatrixHistory from './pages/RouteMatrixHistory'
import UserManagement from './pages/UserManagement'
import CurrenciesPage from './pages/CurrenciesPage'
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
          {/* 产品线管理 */}
          <Route path="sparrow" element={<SparrowDashboard />} />
          <Route path="flyroutematrix" element={<RouteMatrixHistory />} />
          {/* 基础数据库 — 通用数据 */}
          <Route path="data/countries" element={<CountriesPage />} />
          <Route path="data/china-cities" element={<ResourceTable resource="cities" fixedFilter={{ country_code: 'CN' }} />} />
          <Route path="data/languages" element={<ResourceTable resource="languages" />} />
          <Route path="data/timezones" element={<ResourceTable resource="timezones" />} />
          <Route path="data/currencies" element={<CurrenciesPage />} />
          {/* 基础数据库 — 航空数据 */}
          <Route path="data/airports" element={<AirportsPage />} />
          <Route path="data/airlines" element={<AirlinesPage />} />
          <Route path="data/planes" element={<PlanesPage />} />
          <Route path="data/manufacturers" element={<ManufacturersPage />} />
          <Route path="data/routes" element={<RoutesPage />} />
          <Route path="data/flight-schedules" element={<FlightSchedulesPage />} />
          {/* 通用管理 */}
          <Route path="users" element={<UserManagement />} />
          <Route path="docs" element={<ApiDocs />} />
          {/* 默认 */}
          <Route index element={<Navigate to="/sparrow" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="top-center" />
    </>
  )
}
