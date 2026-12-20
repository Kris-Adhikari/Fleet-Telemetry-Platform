import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { FleetOverview } from './pages/FleetOverview';
import { VehicleDetail } from './pages/VehicleDetail';
import { AlertsPage } from './pages/AlertsPage';

function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="text-lg text-zinc-300">Page not found</p>
      <Link to="/" className="mt-3 inline-block text-sm text-sky-400 hover:text-sky-300">
        ← Back
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<FleetOverview />} />
        <Route path="vehicles/:id" element={<VehicleDetail />} />
        <Route path="alerts" element={<AlertsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
