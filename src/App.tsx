import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useStore } from './store/store'
import { Palette, Shell, Toaster } from './ui/Shell'
import Login from './screens/Login'
import MapHome from './screens/MapHome'
import Argent from './screens/Argent'
import Biens from './screens/Biens'
import Bien from './screens/Bien'
import Interventions from './screens/Interventions'
import Messages from './screens/Messages'
import Rapports from './screens/Rapports'
import { Owner, Owners } from './screens/Owners'
import { TenantPage, Tenants } from './screens/Tenants'
import BailFlow from './screens/BailFlow'
import ParcoursLocatif from './screens/ParcoursLocatif'
import Portal from './screens/Portal'
import TenantApp from './screens/TenantApp'
import NewProperty from './screens/NewProperty'
import Import from './screens/Import'
import Reprise from './screens/Reprise'
import Settings from './screens/Settings'
import { TenantSheet } from './screens/sheets'
import Signup from './screens/Signup'
import Landing from './screens/Landing'
import EtatDesLieux from './screens/EtatDesLieux'
import Onboarding from './screens/Onboarding'
import AgencyMobile from './screens/AgencyMobile'
import { Guard } from './ui/Guard'
import Immeuble from './screens/Immeuble'
import Growth from './screens/Growth'
import { LeadFormPage, SimulatorPage } from './screens/Acquisition'
import Visite from './screens/Visite'
import MobileDemo from './screens/MobileDemo'
import ArtisanPortal from './screens/ArtisanPortal'
import InsurancePortal from './screens/InsurancePortal'
import AccountantPortal from './screens/AccountantPortal'
import Pilotage from './screens/Pilotage'
import Planning from './screens/Planning'
import { DemoGuide } from './ui/DemoGuide'

export default function App() {
  const loc = useLocation()
  const loggedIn = useStore((s) => s.loggedIn)
  const authView = useStore((s) => s.authView)
  const migrated = useStore((s) => s.migrated)
  const onboarded = useStore((s) => s.onboarded)
  // Portail artisan : lien sécurisé, sans compte ni connexion à LocMate
  if (loc.pathname.startsWith('/assurance/'))
    return (
      <div className="h-full overflow-y-auto">
        <InsurancePortal token={loc.pathname.slice('/assurance/'.length)} />
        <Toaster />
      </div>
    )
  if (loc.pathname.startsWith('/comptable/'))
    return (
      <div className="h-full overflow-y-auto">
        <AccountantPortal token={loc.pathname.slice('/comptable/'.length)} />
        <Toaster />
      </div>
    )
  if (loc.pathname.startsWith('/intervention/'))
    return (
      <div className="h-full overflow-y-auto">
        <ArtisanPortal token={loc.pathname.slice('/intervention/'.length)} />
        <Toaster />
      </div>
    )
  if (!loggedIn)
    return (
      <div className="h-full overflow-y-auto">
        {authView === 'signup' ? <Signup /> : authView === 'login' ? <Login /> : <div className="lm-keep contents"><Landing /></div>}
        <Toaster />
      </div>
    )
  if (!migrated && loc.pathname !== '/reprise')
    return (
      <div className="h-full overflow-y-auto">
        <Reprise />
        <Toaster />
      </div>
    )
  if (!onboarded)
    return (
      <div className="h-full overflow-y-auto">
        <Onboarding />
        <Toaster />
      </div>
    )
  return (
    <>
      <Routes>
        <Route path="/bail" element={<Full><Guard feature="lease_generation" bare><BailFlow /></Guard></Full>} />
        <Route path="/parcours-locatif" element={<Full><Guard feature="lease_generation" bare><ParcoursLocatif /></Guard></Full>} />
        <Route path="/import" element={<Full><Import /></Full>} />
        <Route path="/reprise" element={<Full><Reprise /></Full>} />
        <Route path="/nouveau-bien" element={<Full><NewProperty /></Full>} />
        <Route path="/espace/:id" element={<Full><Guard feature="owner_portal" bare><div className="lm-keep contents"><Portal /></div></Guard></Full>} />
        <Route path="/app-locataire" element={<Full><Guard feature="tenant_portal" bare><div className="lm-keep contents"><TenantApp /></div></Guard></Full>} />
        <Route path="/app-locataire/:id" element={<Full><Guard feature="tenant_portal" bare><div className="lm-keep contents"><TenantApp /></div></Guard></Full>} />
        <Route path="/demande-de-gestion" element={<Full><Guard feature="growth_crm" bare><LeadFormPage /></Guard></Full>} />
        <Route path="/simulateur" element={<Full><Guard feature="growth_crm" bare><SimulatorPage /></Guard></Full>} />
        <Route path="/visite/:id" element={<Full><Guard feature="visit" bare><div className="lm-keep contents"><Visite /></div></Guard></Full>} />
        <Route path="/edl/:id" element={<Full><Guard feature="visit" bare><div className="lm-keep contents"><EtatDesLieux /></div></Guard></Full>} />
        <Route path="/demo-mobile" element={<Full><Guard feature="mobile_clients" bare><div className="lm-keep contents"><MobileDemo /></div></Guard></Full>} />
        <Route path="/mobile" element={<Full><Guard feature="mobile_agency" bare><div className="lm-keep contents"><AgencyMobile /></div></Guard></Full>} />
        <Route element={<Shell />}>
          <Route index element={<div className="lm-keep contents"><MapHome /></div>} />
          <Route path="argent" element={<Guard perm="argent"><Argent /></Guard>} />
          <Route path="rapports" element={<Guard perm="argent"><Rapports /></Guard>} />
          <Route path="biens" element={<Biens />} />
          <Route path="biens/:id" element={<Bien />} />
          <Route path="immeubles/:id" element={<Immeuble />} />
          <Route path="growth" element={<Guard feature="growth_crm"><Growth /></Guard>} />
          <Route path="equipe" element={<Guard feature="team_management"><Pilotage /></Guard>} />
          <Route path="pilotage" element={<Navigate to="/equipe" replace />} />
          <Route path="encaissements" element={<Navigate to="/argent" replace />} />
          <Route path="proprietaires" element={<Guard perm="argent"><Owners /></Guard>} />
          <Route path="proprietaires/:id" element={<Guard perm="argent"><Owner /></Guard>} />
          <Route path="locataires" element={<Tenants />} />
          <Route path="locataires/:id" element={<TenantPage />} />
          <Route path="comptabilite" element={<Navigate to="/argent?vue=compta" replace />} />
          <Route path="relocation" element={<Navigate to="/" replace />} />
          <Route path="planning" element={<Planning />} />
          <Route path="interventions" element={<Guard feature="incident_management"><Interventions /></Guard>} />
          <Route path="conformite" element={<Navigate to="/" replace />} />
          <Route path="messages" element={<Guard feature="messaging"><Messages /></Guard>} />
          <Route path="parametres" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Palette />
      <TenantSheet />
      <DemoGuide />
      <Toaster />
    </>
  )
}

function Full({ children }: { children: React.ReactNode }) {
  return <div className="h-full overflow-y-auto bg-mist">{children}</div>
}
