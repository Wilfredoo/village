import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import { AuthProvider, useAuth, VillageDataProvider } from './lib/session'
import { ClaimInvite, NotConfigured, Welcome } from './screens/Welcome'
import { Home } from './screens/Home'
import { AllContacts, CoreContacts, TagContacts } from './screens/Contacts'
import { Chat } from './screens/Chat'
import { Invites } from './screens/Invites'
import { Settings } from './screens/Settings'

export function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Gate />
      </BrowserRouter>
    </AuthProvider>
  )
}

function Gate() {
  const { state } = useAuth()
  if (state.status === 'loading') return <main className="welcome"><h1 className="wordmark">Village</h1></main>
  if (state.status === 'signedOut') return <Welcome />
  if (state.status === 'needsInvite') return <ClaimInvite />
  return (
    <VillageDataProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/core" element={<CoreContacts />} />
        <Route path="/contacts" element={<AllContacts />} />
        <Route path="/tag/:tagId" element={<TagContacts />} />
        <Route path="/chat/:connectionId" element={<Chat />} />
        <Route path="/invites" element={<Invites />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </VillageDataProvider>
  )
}
