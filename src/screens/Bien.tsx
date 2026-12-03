import { MVP } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronRight, ClipboardCheck, DoorOpen, FileSignature, FileText, Plus, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PERIOD, TODAY, daysBetween } from '../data/seed'
import { lotStatement } from '../lib/finance'
import { eur, fmtDate, monthLabel, pct, relDays } from '../lib/format'
import { useStatementInput } from '../lib/selectors'
import { leaseStatusMeta, lotStatusMeta, regimeMeta } from '../lib/status'
import { FREQ_LABEL, INDEX_LABEL } from '../domain/lease'
import type { Lease } from '../data/types'
import { useStore, useCan, usePerm } from '../store/store'
import { Mate, Avatar, Bar, Button, Pills, Status, cn } from '../ui/kit'
import { Page } from '../ui/Shell'
import { LeaseReviewSheet } from './sheets'
import { VatPanel } from '../ui/Vat'
import { TaskDialog } from './Pilotage'
import { AddDocumentDialog, DocumentsTab, ExchangesTab, HistoryTab, IncidentsTab, NewIncidentDialog, PaymentsTab } from '../ui/LotTabs'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { DepartureDialog, ObligationsPanel } from '../ui/Departure'
import { LotAccountView } from '../ui/LotAccount'
import { ContractPreview } from '../ui/ContractPreview'
import { rentalProposalHtml } from '../lib/growthDocs'
import { LeaseCta, PropertySheetTab, useSheet } from '../ui/PropertySheet'
import { DepositDialog, useDepositsToSettle } from '../ui/Deposit'
import { refundOf, STATUS_LABEL as DEPOSIT_STATUS } from '../lib/deposits'
import { parcoursLabel, useParcoursOf } from './ParcoursLocatif'

export default function Bien() {
  const { id } = useParams()
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === id))
  const b = useStore((s) => s.buildings.find((x) => x.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const tenant = useStore((s) => s.tenants.find((t) => t.id === lot?.tenantId))
  const lease = useStore((s) => s.leases.find((l) => l.id === lot?.leaseId))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === lot?.ownerId))
  const events = useStore((s) => s.events)
  const openTenant = useStore((s) => s.openTenant)
  const signLease = useStore((s) => s.signLease)
  const validateLease = useStore((s) => s.validateLease)
  const me = useStore((s) => s.team.find((m) => m.id === s.meId))
  const toast = useStore((s) => s.toast)
  const input = useStatementInput()
  const [why, setWhy] = useState(false)
  const [doc, setDoc] = useState(false)
  const [sp] = useSearchParams()
  const [tab, setTab] = useState<'apercu' | 'fiche' | 'documents' | 'incidents' | 'paiements' | 'echanges' | 'historique'>((sp.get('tab') as 'incidents') ?? 'apercu')
  const sheet = useSheet(id)
  const parcours = useParcoursOf(id)
  const importing = sp.get('import') === '1'
  // Un champ manquant renvoie directement à l'endroit à corriger, dans l'onglet « Fiche du bien »
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null)
  const jumpTo = (fid: string) => (setTab('fiche'), setJump((j) => ({ id: fid, n: (j?.n ?? 0) + 1 })))
  const [addDoc, setAddDoc] = useState(false)
  const [newIncident, setNewIncident] = useState(false)
  const canIncidents = useCan('incident_management')
  const canMessages = useCan('messaging')
  const canTeam = useCan('team_management')
  const canMoney = usePerm('argent')
  // Centraliser : pas de génération de bail, on enregistre le bail existant (import)
  const canLease = useCan('lease_generation')
  const canVisit = useCan('visit')
  const leaseTo = canLease ? `/bail?lot=${lot?.id}` : '/import'
  const team = useStore((s) => s.team)
  const lotManager = useStore((s) => s.lotManager)
  const buildingManager = useStore((s) => s.buildingManager)
  const setLotManager = useStore((s) => s.setLotManager)
  const [newTask, setNewTask] = useState(false)
  const [departure, setDeparture] = useState(false)
  const buildingView = useStore((s) => s.features.immeuble)
  const docCount = useStore((s) => s.documents.filter((d) => d.lotId === id).length)
  const ticketCount = useStore((s) => s.tickets.filter((t) => t.lotId === id && t.stage !== 'termine').length)
  const counts = { docs: docCount, tickets: ticketCount }
  const depositsTodo = useDepositsToSettle()
  const [deposit, setDeposit] = useState<string | null>(null)

  if (!lot || !b || !sheet) return <Page>Bien introuvable.</Page>
  const res = sheet.res
  const st = lotStatement(input, lot, PERIOD)
  const evs = events.filter((e) => e.lotId === lot.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
  const free = lot.status === 'vacant' || lot.status === 'travaux' || lot.status === 'preparation'
  const progress = lease ? Math.min(100, Math.max(0, (daysBetween(lease.start, TODAY) / daysBetween(lease.start, lease.end)) * 100)) : 0
  const month = monthLabel(PERIOD).split(' ')[0]

  return (
    <Page>
      <div className="mb-4 flex flex-wrap items-center gap-1 text-[12.5px] text-muted">
        <button onClick={() => nav('/')} className="hover:text-ink">Carte</button>
        <span>›</span>
        <button onClick={() => nav(buildingView ? `/immeubles/${b.id}` : '/biens')} className="hover:text-ink">{b.name}</button>
        <span>›</span>
        <span>{lot.floor > 0 ? `${lot.floor === 1 ? '1er' : `${lot.floor}e`} étage` : lot.floor === 0 ? 'Rez-de-chaussée' : 'Sous-sol'}</span>
        <span>›</span>
        <span className="font-semibold text-ink">Lot {lot.number}</span>
      </div>

      {parcours && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-frost px-4 py-3" data-testid="parcours-resume">
          <span className="min-w-0 flex-1 text-[14px]">
            <b className="text-electric">Parcours locatif en cours</b> · {parcoursLabel(parcours)}
          </span>
          <Button size="sm" variant="brand" onClick={() => nav(`/parcours-locatif?lot=${lot.id}`)}>
            Reprendre
          </Button>
        </div>
      )}
      <div className={cn('mb-6', tab === 'apercu' ? 'rounded-[28px] border border-white bg-[linear-gradient(120deg,#ffffff_0%,#f3f7ff_45%,#e3ecff_100%)] p-6 shadow-[0_20px_50px_-30px_rgba(10,79,224,0.35)]' : '[&_[data-hdr-extra]]:hidden')} data-testid="bien-header">
        <div className="min-w-0">
          <div data-hdr-extra className="flex flex-wrap items-center gap-2">
            <Status tone={lotStatusMeta[lot.status].tone}>{lotStatusMeta[lot.status].label}</Status>
            <Status tone={res.sector ? 'neutral' : 'warn'}>{res.sectorDef ? res.sectorDef.name : 'Secteur à compléter'}</Status>
            <button onClick={() => setTab('fiche')} className="rounded-full bg-frost px-2.5 py-1 text-[12px] font-semibold text-electric hover:bg-ice" data-testid="sheet-chip">
              Fiche complète à {res.pct} %
            </button>
          </div>
          <h1 className="mt-3 text-[32px] leading-[1.08] font-extrabold tracking-[-0.035em]">
            {b.name} · {lot.number}
          </h1>
          <p data-hdr-extra className="mt-2 text-[14px] text-muted">
            {b.address}, {b.quartier} · {lot.type} · {lot.surface} m² · {lot.floor > 0 ? `${lot.floor === 1 ? '1er' : `${lot.floor}e`} étage` : lot.floor === 0 ? 'rez-de-chaussée' : 'sous-sol'}
          </p>
        </div>
        <div data-hdr-extra className="mt-4 flex flex-wrap items-center gap-2">
        {free || (lot.status === 'loue' && !lease) ? (
          <LeaseCta lotId={lot.id} res={res} onJump={jumpTo} importing={importing || (lot.status === 'loue' && !lease)} />
        ) : lease?.status === 'a_controler' ? (
          <Button variant="brand" disabled={!(me?.role === 'admin' || me?.role === 'gestionnaire') || lease.regime === 'autre' || lease.regime === 'a_confirmer'} onClick={() => (validateLease(lease.id), toast({ title: 'Bail contrôlé', description: 'Envoyé pour signature (simulation)' }))}>
            Contrôler et envoyer pour signature
          </Button>
        ) : lease?.status === 'signature' ? (
          <Button variant="brand" onClick={() => (signLease(lease.id), toast({ title: 'Bail signé par toutes les parties', description: 'Simulation · le bien passe au statut « Loué »' }))}>
            Simuler la signature
          </Button>
        ) : lot.tenantId ? (
          <>
            {lease?.regime === 'libre' && (lease.status === 'actif' || lease.status === 'preavis') && (
              <Button variant="brand" onClick={() => nav(`/bail?lot=${lot.id}&from=${lease.id}`)} data-testid="renew-lease">
                Renouveler le bail
              </Button>
            )}
            {canVisit && <Button onClick={() => nav(`/edl/nouveau?kind=sortie&lot=${lot.id}`)}>État des lieux de sortie</Button>}
            <Button variant={lot.status === 'preavis' ? 'brand' : 'secondary'} onClick={() => setDeparture(true)}>
              Enregistrer le départ
            </Button>
          </>
        ) : null}
          <span className="ml-auto flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setAddDoc(true)}>
              + Document
            </Button>
            {canTeam && (
              <Button variant="ghost" size="sm" onClick={() => setNewTask(true)}>
                + Tâche
              </Button>
            )}
            {canIncidents && (
              <Button variant="ghost" size="sm" onClick={() => setNewIncident(true)}>
                + Incident
              </Button>
            )}
          </span>
        </div>
      </div>
      {lot.tenantId && <DepartureDialog lot={lot} open={departure} onClose={() => setDeparture(false)} />}
      <ObligationsPanel lotId={lot.id} compact />
      {depositsTodo
        .filter((x) => x.lease.lotId === lot.id)
        .map(({ lease: old, settlement }) => (
          <section key={old.id} className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-brand/20 bg-frost/50 px-5 py-4" data-testid="deposit-banner">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-brand">Dépôt de garantie · bail terminé le {fmtDate(old.end)}</div>
              <div className="text-[15px] font-bold">
                {settlement ? `${eur(Math.max(0, refundOf(settlement)))} à restituer · ${DEPOSIT_STATUS[settlement.status].label.toLowerCase()}` : `${eur(old.deposit)} détenus · décompte à préparer`}
              </div>
            </div>
            <Button variant="brand" onClick={() => setDeposit(old.id)}>
              {settlement ? 'Voir le décompte' : 'Préparer le décompte'}
            </Button>
          </section>
        ))}
      <DepositDialog leaseId={deposit} open={!!deposit} onClose={() => setDeposit(null)} />

      {lot.status === 'preparation' && <PreparationCard lotId={lot.id} />}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Pills
          value={tab}
          onChange={setTab}
          items={[
            { value: 'apercu', label: 'Vue d’ensemble' },
            { value: 'fiche', label: 'Fiche du bien' },
            { value: 'documents', label: 'Documents', count: counts.docs },
            ...(canIncidents ? [{ value: 'incidents' as const, label: 'Incidents', count: counts.tickets }] : []),
            { value: 'paiements', label: canMoney ? 'Comptabilité' : 'Paiements' },
            ...(canMessages ? [{ value: 'echanges' as const, label: 'Échanges' }] : []),
            { value: 'historique', label: 'Historique' },
          ]}
        />
      </div>
      {tab === 'fiche' && <PropertySheetTab lotId={lot.id} jump={jump} importing={importing || (lot.status === 'loue' && !lease)} />}
      {tab === 'documents' && <DocumentsTab lot={lot} onAdd={() => setAddDoc(true)} />}
      {tab === 'incidents' && <IncidentsTab lot={lot} onNew={() => setNewIncident(true)} />}
      {tab === 'paiements' && (
        <div className="space-y-5">
          {canMoney && <LotAccountView lotId={lot.id} compact />}
          <PaymentsTab lot={lot} />
        </div>
      )}
      {tab === 'echanges' && <ExchangesTab lot={lot} />}
      {tab === 'historique' && <HistoryTab lot={lot} />}
      <AddDocumentDialog lot={lot} open={addDoc} onClose={() => setAddDoc(false)} />
      <NewIncidentDialog lot={lot} open={newIncident} onClose={() => setNewIncident(false)} />
      <TaskDialog open={newTask} onClose={() => setNewTask(false)} link={`/biens/${lot.id}`} linkLabel={`${b.name} · lot ${lot.number}`} defaultAssignee={lotManager[lot.id] ?? buildingManager[b.id]} />
      {tab === 'apercu' && (
      <div className="grid items-start gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5">
          {/* Ce mois-ci */}
          {lot.tenantId && st.echeance ? (
            <section className="card p-5">
              <div className="text-[13px] text-muted">Pour le propriétaire en {month}</div>
              <div className="num mt-1 text-[28px] font-extrabold tracking-[-0.03em] text-ink">{eur(st.net, true)}</div>
              <div className="mt-3 divide-y divide-[#eef1f6] text-[14px] [&>*]:py-2">
                <Row k={st.vatPart > 0 ? 'Loyer encaissé HT' : 'Loyer encaissé'} v={eur(st.rentPart, true)} />
                {st.vatPart > 0 && <Row k="TVA encaissée pour le propriétaire" v={eur(st.vatPart, true)} />}
                <Row k={`Honoraires de gestion · ${pct(st.rate, st.rate % 1 ? 1 : 0)}`} v={`− ${eur(st.commission, true)}`} />
                {st.fees.map((f) => (
                  <Row key={f.label} k={f.label} v={`− ${eur(f.amount, true)}`} />
                ))}
                {st.expenses.map((x) => (
                  <Row key={x.id} k={x.label} v={`− ${eur(x.amount, true)}`} />
                ))}
                {st.advances.map((x) => (
                  <Row key={`av-${x.id}`} k={`${x.label} · à la charge du locataire (avancée)`} v={`− ${eur(x.amount, true)}`} />
                ))}
                {st.reimbursed.map((x) => (
                  <Row key={`rb-${x.id}`} k={`${x.label} · remboursé par le locataire`} v={`+ ${eur(x.amount, true)}`} />
                ))}
                <div className="flex items-center justify-between font-bold">
                  <span>Net reversé</span>
                  <span className="num text-brand">{eur(st.net, true)}</span>
                </div>
              </div>
              <button onClick={() => setWhy(!why)} className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand">
                Comment ce montant est-il calculé ? <ChevronDown size={16} className={cn('transition-transform', why && 'rotate-180')} />
              </button>
              <AnimatePresence>
                {why && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-4 space-y-2 rounded-2xl bg-mist p-5 text-[14px] leading-relaxed text-body">
                      <p>
                        Le locataire a payé <b>{eur(st.collected, true)}</b> le {fmtDate(st.echeance.payments[0]?.date ?? TODAY)}. La part loyer est de <b>{eur(st.rentPart, true)}</b>, les <b>{eur(st.chargesPart, true)}</b> de charges restent sur le compte de charges du bien.
                      </p>
                      <p>
                        Le mandat <b>{mandate?.ref}</b> prévoit {pct(st.rate, 2)} TTC sur le loyer encaissé : {eur(st.base, true)} × {pct(st.rate, 2)} = <b>{eur(st.commission, true)}</b> (dont {eur(st.commissionVAT, true)} de TVA).
                      </p>
                      {lease && <p>Le dépôt de garantie de {eur(lease.deposit)} est conservé à part et n’entre jamais dans le reversement.</p>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          ) : lot.tenantId && lease ? (
            <section className="card p-7">
              <div className="text-[14px] font-medium text-muted">Bail {lease.ref}</div>
              <div className="mt-2 text-[20px] font-bold tracking-[-0.02em]">{lease.status === 'actif' ? 'Bail actif, premier appel à venir.' : 'Bail en préparation.'}</div>
              <p className="mt-2 text-[15px] text-muted">
                {lease.terms?.schedule[0] ? `Premier appel : ${eur(lease.terms.schedule[0].total, true)} pour la période du ${fmtDate(lease.terms.schedule[0].parts[0].from)}${lease.terms.schedule[0].prorata ? ' (prorata au jour près)' : ''}.` : `Effet le ${fmtDate(lease.start)}.`}
              </p>
            </section>
          ) : (
            <section className="luminous rounded-2xl border border-line p-8">
              <div className="mb-3"><Mate width={84} mood={!canLease || res.gate === 'ok' || res.gate === 'not_habitation' ? 'content' : 'surpris'} /></div>
              <div className="text-[20px] font-bold tracking-[-0.02em]">{!canLease ? 'Ce bien est prêt à être loué.' : res.gate === 'ok' || res.gate === 'not_habitation' ? 'Ce bien est prêt à être loué.' : res.gate === 'no_template' ? 'Bail à préparer hors modèle.' : 'Fiche à compléter avant le bail.'}</div>
              <p className="mt-2 max-w-md text-[15px] text-muted">
                {!canLease
                  ? 'Une fois le bail signé, importez-le : loyers, échéances et alertes se mettent en place. Génération assistée des baux : offre Automatiser.'
                  : res.gate === 'ok'
                    ? 'La fiche du bien est complète : le bail reprend la désignation, les conditions financières et l’indexation sans ressaisie.'
                    : res.gate === 'no_template'
                      ? `Aucun modèle de bail n’est encore configuré pour le ${res.sectorDef?.name.toLowerCase()}. Un bail déjà signé peut être enregistré.`
                      : res.gate === 'no_sector'
                        ? 'Le secteur du bien n’est pas renseigné : il décide du modèle de bail.'
                        : `${res.leaseMissing.length} information${res.leaseMissing.length > 1 ? 's' : ''} du bail manque${res.leaseMissing.length > 1 ? 'nt' : ''} encore dans la fiche (fiche complète à ${res.pct} %).`}
              </p>
              <div className="mt-6">
                <LeaseCta lotId={lot.id} res={res} onJump={jumpTo} />
              </div>
            </section>
          )}

          {/* Bail */}
          {lease && (
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold">Bail {lease.ref}</h2>
                <button onClick={() => setDoc(true)} className="text-[13px] font-semibold text-brand">
                  Voir le contrat
                </button>
              </div>
              <div className="mt-3 flex justify-between text-[12px] text-muted">
                <span>{fmtDate(lease.start)}</span>
                <span>{fmtDate(lease.end)}</span>
              </div>
              <Bar value={progress} className="mt-2" />
              <div className="mt-1.5 text-[12px] text-[#6b7487]">Se termine {relDays(lease.end)}</div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <Fact k="Loyer" v={eur(lease.rent)} />
                <Fact k="Charges" v={eur(lease.charges)} />
                <Fact k="Dépôt" v={eur(lease.deposit)} />
              </div>
              <div className="mt-3 text-[12.5px] text-muted">
                {regimeMeta[lease.regime].label} · paiement le {lease.paymentDay} du mois
              </div>
              {lease.terms && <LeaseRules lease={lease} />}
              {lease.regime === 'libre' && (lease.status === 'actif' || lease.status === 'preavis' || lease.status === 'signature') && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                  <Button size="sm" onClick={() => nav(`/bail?lot=${lot.id}&from=${lease.id}&mode=dup`)}>
                    Dupliquer pour un nouveau locataire
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section className="card divide-y divide-[#f1f3f8] px-2 py-1">
            {owner ? (
              <Person label="Propriétaire" name={owner.name} sub={owner.kind === 'societe' ? `Représentée par ${owner.representative}` : owner.email} hue={owner.hue} square={owner.kind === 'societe'} onClick={() => nav(`/proprietaires/${owner.id}`)} />
            ) : (
              <button onClick={() => jumpTo('owner')} className="flex w-full items-center gap-3.5 rounded-2xl p-4 text-left hover:bg-frost/50">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-line-strong text-faint">?</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] text-faint">Propriétaire</span>
                  <span className="block text-[15px] font-semibold">À choisir dans la fiche</span>
                </span>
              </button>
            )}
            {tenant && <Person label="Locataire" name={`${tenant.firstName} ${tenant.lastName}`} sub={tenant.email} hue={tenant.hue} onClick={() => openTenant(tenant.id)} />}
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold">Le bien</h2>
              <button onClick={() => setTab('fiche')} className="text-[13px] font-semibold text-brand">
                Compléter la fiche
              </button>
            </div>
            <Bar value={res.pct} className="mt-3" />
            <div className="mt-1.5 text-[12px] text-[#6b7487]">Fiche complète à {res.pct} % · {res.ready ? 'prête pour un bail' : 'pas encore prête pour un bail'}</div>
            <div className="mt-3 divide-y divide-[#eef1f6] text-[14px] [&>*]:py-2">
              <Row k="Secteur" v={res.sectorDef ? res.sectorDef.name : 'À compléter'} />
              <Row k="Immeuble" v={`${b.name} (${b.built})`} />
              <Row k="Surface" v={`${lot.surface} m²`} />
              <Row k="Vue" v={lot.view} />
              <Row k="Annexes" v={lot.annexes.join(', ') || '—'} />
              {canTeam && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted">Gestionnaire</span>
                  <select value={lotManager[lot.id] ?? ''} onChange={(e) => (setLotManager(lot.id, e.target.value), toast({ title: 'Gestionnaire mis à jour', description: e.target.value ? team.find((m) => m.id === e.target.value)?.name : 'Celui de l’immeuble' }))} className="max-w-[220px] bg-transparent text-right font-medium text-ink outline-none">
                    <option value="">{buildingManager[b.id] ? `${team.find((m) => m.id === buildingManager[b.id])?.name} (immeuble)` : 'Non attribué'}</option>
                    {team.filter((m) => m.role !== 'comptable').map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </section>

          <VatPanel lot={lot} />

          {evs.length > 0 && (
            <section className="card p-5">
              <h2 className="text-[17px] font-bold">Derniers événements</h2>
              <div className="mt-4 space-y-4">
                {evs.map((e) => (
                  <div key={e.id} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand/60" />
                    <div>
                      <div className="text-[14px] text-ink">{e.label}</div>
                      <div className="text-[13px] text-faint">
                        {fmtDate(e.date)} · {e.actor}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      )}
      {lease?.contract ? <ContractPreview open={doc} leaseId={lease.id} onClose={() => setDoc(false)} /> : <LeaseReviewSheetReadonly open={doc} leaseId={lease?.id ?? null} onClose={() => setDoc(false)} />}
    </Page>
  )
}

function LeaseReviewSheetReadonly({ open, leaseId, onClose }: { open: boolean; leaseId: string | null; onClose: () => void }) {
  return <LeaseReviewSheet leaseId={open ? leaseId : null} onClose={onClose} readonly />
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted">{k}</span>
      <span className="num text-right font-medium text-ink">{v}</span>
    </div>
  )
}
function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-[#f6f8fc] px-3 py-2.5">
      <div className="text-[12px] text-muted">{k}</div>
      <div className="num text-[15px] font-bold">{v}</div>
    </div>
  )
}
function Person({ label, name, sub, hue, square, onClick }: { label: string; name: string; sub: string; hue: number; square?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-frost/50">
      <Avatar name={name} hue={hue} size={36} square={square} />
      <div className="min-w-0 flex-1">
        <div className="text-[12px] text-[#6b7487]">{label}</div>
        <div className="truncate text-[15px] font-semibold">{name}</div>
      </div>
      <ChevronRight size={16} className="text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
    </button>
  )
}

/** Bien créé depuis une visite : les étapes suivantes, sans ressaisie. */
function PreparationCard({ lotId }: { lotId: string }) {
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))!
  const canLease = useCan('lease_generation')
  const b = useStore((s) => s.buildings.find((x) => x.id === lot.buildingId))!
  const visit = useStore((s) => s.visits.find((v) => v.lotId === lotId))
  const agency = useStore((s) => s.agency)
  const updateLot = useStore((s) => s.updateLot)
  const toast = useStore((s) => s.toast)
  const [pdf, setPdf] = useState(false)
  const d = lot.details ?? {}
  return (
    <section className="mb-8 rounded-[28px] border border-warn/25 bg-warn-bg/50 p-6">
      <HtmlPrintPreview html={pdf ? rentalProposalHtml(lot, b, agency, visit) : ''} name={`proposition-location-${lot.id}.html`} title="Proposition de location · aperçu" sub="Reprise de la fiche du bien · conditions à confirmer" open={pdf} onClose={() => setPdf(false)} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-warn">En préparation</div>
          <div className="mt-1 text-[17px] font-bold">{visit ? `Créé depuis la visite du ${fmtDate(visit.date)}` : 'Bien à compléter avant la mise en location'}</div>
          <div className="mt-1 text-[14px] text-muted">
            {[d.bedrooms ? `${d.bedrooms} ch.` : '', d.bathrooms ? `${d.bathrooms} sdb` : '', d.kitchen ? `cuisine ${d.kitchen.toLowerCase()}` : '', d.furnished ? 'meublé' : '', lot.rent ? `${eur(lot.rent)} + ${eur(lot.charges)} de charges` : '', d.deposit ? `dépôt ${eur(d.deposit)}` : '', d.photos ? `${d.photos} photo${d.photos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}
          </div>
          {(d.leaseType || d.highlights?.length || d.docsMissing?.length || d.toValidate?.length || d.works) && (
            <div className="mt-3 space-y-1 text-[13px]">
              {(d.leaseType || d.leaseDuration) && <div>{[d.leaseType, d.leaseDuration, d.chargesKind && `charges : ${d.chargesKind.toLowerCase()}`].filter(Boolean).join(' · ')}</div>}
              {d.highlights?.length ? <div><b>Points forts :</b> {d.highlights.join(', ')}</div> : null}
              {d.works && <div><b>Travaux avant location :</b> {d.works}</div>}
              {d.toValidate?.length ? <div className="text-warn"><b>À valider avec le propriétaire :</b> {d.toValidate.join(', ')}</div> : null}
              {d.docsMissing?.length ? <div className="text-warn"><b>Documents à obtenir :</b> {d.docsMissing.join(', ')}</div> : null}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="brand" onClick={() => setPdf(true)}>
            Préparer une proposition de location
          </Button>
          {canLease && <Button onClick={() => nav(`/bail?lot=${lot.id}`)}>Préparer le bail</Button>}
          {visit && !MVP && <Button variant="ghost" onClick={() => nav(`/visite/${visit.id}`)}>Fiche de visite</Button>}
          <Button variant="ghost" onClick={() => (updateLot(lot.id, { status: 'vacant' }), toast({ title: 'Bien prêt à louer', description: 'Statut « Vacant » · visible sur la carte' }))}>
            Marquer prêt à louer
          </Button>
        </div>
      </div>
    </section>
  )
}

/** Règles du bail créées par le parcours « Nouveau bail » : indexation, dépôt, alertes, journal. */
function LeaseRules({ lease }: { lease: Lease }) {
  const t = lease.terms!
  const [open, setOpen] = useState(false)
  const ix = t.indexation
  const next = t.alerts.filter((a) => a.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date))[0]
  return (
    <div className="mt-5 border-t border-line pt-4 text-[14px]" data-testid="lease-rules">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between font-semibold">
        <span className="flex items-center gap-2.5">
          <Mate width={40} mood="concentre" />
          Règles du bail · {leaseStatusMeta[lease.status].label} · version {t.version}
        </span>
        <ChevronDown size={16} className={cn('transition', open && 'rotate-180')} />
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-mist px-3 py-2">
          <div className="text-[12px] text-muted">Appels</div>
          <div className="font-semibold">{FREQ_LABEL[t.frequency]}{t.frequencyChanges.length ? ` → ${FREQ_LABEL[t.frequencyChanges[0].frequency].toLowerCase()} le ${fmtDate(t.frequencyChanges[0].from)}` : ''}</div>
        </div>
        <div className="rounded-xl bg-mist px-3 py-2">
          <div className="text-[12px] text-muted">Indexation</div>
          <div className="font-semibold">{ix.kind === 'aucune' ? 'Aucune' : `${INDEX_LABEL[ix.kind]} · ${fmtDate(ix.firstRevision)}${ix.floorPct !== undefined ? ` · plancher ${ix.floorPct} %` : ''}`}</div>
        </div>
        <div className="rounded-xl bg-mist px-3 py-2">
          <div className="text-[12px] text-muted">Dépôt</div>
          <div className="font-semibold">{t.deposit.months} mois · {t.deposit.holder === 'agence' ? 'agence' : t.deposit.holder === 'proprietaire' ? 'propriétaire' : 'tiers'}</div>
        </div>
        <div className="rounded-xl bg-mist px-3 py-2">
          <div className="text-[12px] text-muted">Prochaine alerte</div>
          <div className="font-semibold">{next ? `${next.label} · ${fmtDate(next.date)}` : '—'}</div>
        </div>
      </div>
      {open && (
        <div className="mt-3 space-y-3 text-[13px]">
          <div>
            <div className="mb-1 font-semibold">Dépôt de garantie</div>
            {t.depositHistory.map((d, i) => (
              <div key={i} className="flex justify-between gap-2 py-0.5">
                <span>{d.label}{d.reason ? ` · ${d.reason}` : ''}</span>
                <span className="num shrink-0">cible {eur(d.target)} · à appeler {eur(d.toCall)}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1 font-semibold">Alertes ({t.alerts.length})</div>
            {t.alerts.map((a) => (
              <div key={a.id} className="flex justify-between gap-2 py-0.5">
                <span>{a.label}</span>
                <span className="shrink-0 text-muted">{fmtDate(a.date)}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1 font-semibold">Journal</div>
            {t.audit.map((a, i) => (
              <div key={i} className="py-0.5 text-muted">
                {fmtDate(a.at.slice(0, 10))} · {a.by} · {a.action}{a.field ? ` (${a.field} : ${a.before} → ${a.after})` : ''}{a.reason ? ` · motif : ${a.reason}` : ''}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
