import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppStateProvider } from './hooks/useAppState'
import AppShell from './components/layout/AppShell'
import Speak from './pages/Speak'
import Prepare from './pages/Prepare'
import MyWords from './pages/MyWords'
import PrivacyShield from './pages/PrivacyShield'
import Settings from './pages/Settings'
import Diagnostics from './pages/Diagnostics'

export default function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Speak />} />
            <Route path="prepare" element={<Prepare />} />
            <Route path="my-words" element={<MyWords />} />
            <Route path="privacy" element={<PrivacyShield />} />
            <Route path="diagnostics" element={<Diagnostics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Speak />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppStateProvider>
  )
}
