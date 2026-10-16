import { motion } from 'motion/react'
import { ArrowRight, CalendarCheck, Check, FileSignature, Send, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Candidate, CandidateStage } from '../data/extra'
import { TODAY, daysBetween } from '../data/seed'
import { eur, fmtDate, fmtDayMonth } from '../lib/format'
import { useStore } from '../store/store'
import { Avatar, Bar, Button, Pills, Sheet, Status, cn } from '../ui/kit'
import { ActivityTabs, Page } from '../ui/Shell'

const COLS: { key: CandidateStage; label: string }[] = [
  { key: 'candidature', label: 'Candidatures' },
  { key: 'visite', label: 'Visites' },
  { key: 'dossier', label: 'Dossier en cours' },
  { key: 'valide', label: 'Dossier validé' },
]

export default function Relocation() {
  const nav = useNavigate()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const leases = useStore((s) => s.leases)
  const candidates = useStore((s) => s.candidates)
  const [lotF, setLotF] = useState('tous')
  const [open, setOpen] = useState<string | null>(null)
  const [ad, setAd] = useState<string | null>(null)
  const toast = useStore((s) => s.toast)
  const toLet = lots.filter((l) => l.status === 'vacant' || l.status === 'preavis')
  const place = (id: string) => {
    const l = lots.find((x) => x.id === id)!
    return `${buildings.find((b) => b.id === l.buildingId)?.name} · ${l.number}`
  }
  const list = candidates.filter((c) => lotF === 'tous' || c.lotId === lotF)
  const cand = candidates.find((c) => c.id === open)

  return (
    <Page width={1240}>
      <ActivityTabs />
      <h1 className="text-[36px] leading-[1.1] font-bold tracking-[-0.03em] md:text-[42px]">Relocation</h1>
      <p className="mt-3 max-w-[640px] text-[16px] text-muted">Du bien libéré au bail signé. LocMate centralise les candidatures, vérifie les dossiers et calcule la solvabilité.</p>

      {/* Biens à louer */}
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {toLet.map((l) => {
          const lease = leases.find((x) => x.lotId === l.id)
          const n = candidates.filter((c) => c.lotId === l.id).length
          const free = l.status === 'vacant' ? `Libre depuis ${l.id === 'cap-7B' ? 30 : 12} jours` : `Libre le ${fmtDate(lease!.end)}`
          return (
            <button key={l.id} onClick={() => setLotF(lotF === l.id ? 'tous' : l.id)} className={cn('card card-hover p-5 text-left', lotF === l.id && 'border-brand shadow-[0_0_0_4px_rgba(31,107,255,0.1)]')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[15.5px] font-semibold">{place(l.id)}</div>
                  <div className="text-[13px] text-muted">
                    {l.type} · {l.surface} m² · {eur(l.rent)}
                  </div>
                </div>
                <Status tone={l.status === 'vacant' ? 'brand' : 'warn'}>{l.status === 'vacant' ? 'Disponible' : 'Préavis'}</Status>
              </div>
              <div className="mt-4 flex items-center justify-between text-[13px]">
                <span className="text-muted">{free}</span>
                <span onClick={(e) => (e.stopPropagation(), setAd(l.id))} className="cursor-pointer font-semibold text-electric hover:underline">Annonce</span>
                <span className={cn('font-semibold', n ? 'text-brand' : 'text-faint')}>{n ? `${n} candidat${n > 1 ? 's' : ''}` : 'Aucun candidat'}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Tableau */}
      <div className="mt-8 grid gap-4 lg:grid-cols-4">
        {COLS.map((col) => {
          const items = list.filter((c) => c.stage === col.key)
          return (
            <div key={col.key} className="min-w-0">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-[14px] font-semibold">{col.label}</span>
                <span className="num text-[13px] text-faint">{items.length}</span>
              </div>
              <div className="min-h-[160px] space-y-3 rounded-[22px] bg-[#eef2fa] p-3">
                {items.map((c) => (
                  <CandidateCard key={c.id} c={c} rent={lots.find((l) => l.id === c.lotId)!.rent} place={place(c.lotId)} onOpen={() => setOpen(c.id)} />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <Sheet open={!!ad} onClose={() => setAd(null)} width={560} title="Annonce prête à publier" subtitle="Rédigée à partir de la fiche du bien · à relire">
        {ad && (() => {
          const l = lots.find((x) => x.id === ad)!
          const b = buildings.find((x) => x.id === l.buildingId)!
          const text = `${b.quartier} · ${l.type} de ${l.surface} m² au ${l.floor}e étage de ${b.name}, ${b.address}. Vue ${l.view.toLowerCase()}${l.annexes.length ? `, ${l.annexes.join(' et ').toLowerCase()}` : ''}. Loyer ${eur(l.rent)} par mois + ${eur(l.charges)} de charges. Disponible ${l.status === 'vacant' ? 'immédiatement' : 'prochainement'}. Visites sur rendez-vous avec Maison Albane.`
          return (
            <div className="space-y-4">
              <div className="rounded-2xl bg-mist p-5 text-[14.5px] leading-relaxed text-body">{text}</div>
              <div className="flex gap-2">
                <Button variant="brand" onClick={() => { try { navigator.clipboard?.writeText(text).catch(() => {}) } catch {} ; toast({ title: 'Annonce copiée', description: 'Collez-la sur votre site ou vos portails' }) }}>Copier l’annonce</Button>
              </div>
              <p className="text-[12px] text-faint">La diffusion automatique vers les portails n’est pas incluse dans la V1.</p>
            </div>
          )
        })()}
      </Sheet>
      <CandidateSheet c={cand} rent={cand ? lots.find((l) => l.id === cand.lotId)!.rent : 0} place={cand ? place(cand.lotId) : ''} onClose={() => setOpen(null)} onLease={() => cand && nav(`/bail?lot=${cand.lotId}`)} />
    </Page>
  )
}

function ratio(c: Candidate, rent: number) {
  return c.income / rent
}

function CandidateCard({ c, rent, place, onOpen }: { c: Candidate; rent: number; place: string; onOpen: () => void }) {
  const r = ratio(c, rent)
  const okDocs = c.docs.filter((d) => d.ok).length
  return (
    <motion.button layout onClick={onOpen} className="card card-hover w-full p-4 text-left">
      <div className="flex items-center gap-3">
        <Avatar name={c.name} hue={c.hue} size={36} />
        <div className="min-w-0">
          <div className="truncate text-[14.5px] font-semibold">{c.name}</div>
          <div className="truncate text-[12.5px] text-muted">{place}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={cn('rounded-full px-2 py-0.5 text-[11.5px] font-semibold', r >= 3 ? 'bg-ok-bg text-ok' : c.guarantor ? 'bg-warn-bg text-warn' : 'bg-crit-bg text-crit')}>Revenus {r.toFixed(1).replace('.', ',')} × loyer</span>
        {c.guarantor && <span className="rounded-full bg-mist px-2 py-0.5 text-[11.5px] font-medium text-muted">Garant</span>}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Bar value={(okDocs / c.docs.length) * 100} className="flex-1" tone={okDocs === c.docs.length ? 'ok' : 'brand'} />
        <span className="num text-[11.5px] text-muted">
          {okDocs}/{c.docs.length}
        </span>
      </div>
      {c.visit && c.stage === 'visite' && <div className="mt-2.5 text-[12px] font-medium text-brand">Visite le {fmtDayMonth(c.visit)}</div>}
    </motion.button>
  )
}

function CandidateSheet({ c, rent, place, onClose, onLease }: { c?: Candidate; rent: number; place: string; onClose: () => void; onLease: () => void }) {
  const update = useStore((s) => s.updateCandidate)
  const toast = useStore((s) => s.toast)
  if (!c) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const r = ratio(c, rent)
  const okDocs = c.docs.filter((d) => d.ok).length
  const complete = okDocs === c.docs.length
  const checks = [
    { ok: r >= 3 || c.guarantor, label: r >= 3 ? `Revenus de ${eur(c.income)} / mois, soit ${r.toFixed(1).replace('.', ',')} fois le loyer` : `Revenus ${r.toFixed(1).replace('.', ',')} × le loyer, compensés par un garant` },
    { ok: complete, label: complete ? 'Dossier complet' : `${c.docs.length - okDocs} pièce(s) manquante(s)` },
    { ok: true, label: 'Pièce d’identité lue et cohérente' },
    { ok: daysBetween(TODAY, c.moveIn) >= 0, label: `Entrée souhaitée le ${fmtDate(c.moveIn, 'long')}` },
  ]
  return (
    <Sheet
      open={!!c}
      onClose={onClose}
      width={560}
      title={c.name}
      subtitle={`${c.profession} · ${c.employer} · ${place}`}
      footer={
        c.stage === 'valide' ? (
          <Button variant="brand" icon={<FileSignature size={16} />} onClick={onLease}>
            Créer le bail
          </Button>
        ) : c.stage === 'candidature' ? (
          <Button variant="brand" icon={<CalendarCheck size={16} />} onClick={() => (update(c.id, { stage: 'visite', visit: '2026-10-18' }), toast({ title: 'Visite proposée le 18 octobre à 11 h', description: `${c.name} reçoit l’invitation · simulation` }), onClose())}>
            Proposer une visite
          </Button>
        ) : c.stage === 'visite' ? (
          <Button variant="brand" onClick={() => (update(c.id, { stage: 'dossier' }), toast({ title: 'Visite effectuée', description: 'Demande des pièces envoyée automatiquement' }), onClose())}>
            Visite effectuée
          </Button>
        ) : (
          <>
            {!complete && (
              <Button icon={<Send size={16} />} onClick={() => toast({ title: 'Pièces demandées', description: `${c.name} reçoit la liste des pièces manquantes · simulation` })}>
                Relancer les pièces
              </Button>
            )}
            <Button variant="brand" icon={<Check size={16} />} disabled={!complete && !(r >= 3)} onClick={() => (update(c.id, { stage: 'valide', docs: c.docs.map((d) => ({ ...d, ok: true })) }), toast({ title: 'Dossier validé', description: 'Prêt pour la création du bail' }), onClose())}>
              Valider le dossier
            </Button>
          </>
        )
      }
    >
      <div className="space-y-7">
        <div className={cn('rounded-[22px] p-6', r >= 3 ? 'luminous border border-line' : 'bg-warn-bg')}>
          <div className="text-[13px] font-medium text-muted">Solvabilité</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="num text-[34px] font-bold tracking-[-0.03em]">{r.toFixed(1).replace('.', ',')}×</span>
            <span className="text-[14px] text-muted">le loyer de {eur(rent)}</span>
          </div>
          <div className="mt-1 text-[13px] text-muted">Règle de l’agence : revenus au moins 3 fois le loyer, ou garant.</div>
        </div>
        <div className="space-y-3">
          {checks.map((k) => (
            <div key={k.label} className="flex items-center gap-3 text-[14.5px]">
              <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', k.ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{k.ok ? <Check size={13} strokeWidth={3} /> : <X size={13} strokeWidth={3} />}</span>
              {k.label}
            </div>
          ))}
        </div>
        <div>
          <div className="mb-3 text-[13px] font-semibold text-body">Pièces du dossier</div>
          <div className="card divide-y divide-line">
            {c.docs.map((d) => (
              <div key={d.label} className="flex items-center justify-between px-5 py-3.5 text-[14px]">
                <span className={d.ok ? 'text-ink' : 'text-muted'}>{d.label}</span>
                {d.ok ? <Status tone="ok">Reçue · lue</Status> : <Status tone="warn">Manquante</Status>}
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-[14px]">
          <Info k="Foyer" v={c.household} />
          <Info k="Source" v={c.source} />
          <Info k="Candidature" v={fmtDate(c.received)} />
          <Info k="Entrée souhaitée" v={fmtDate(c.moveIn)} />
        </div>
        <p className="text-[12.5px] text-faint">La sélection reste une décision humaine. Les critères affichés sont des règles de l’agence, paramétrables et non discriminatoires.</p>
      </div>
    </Sheet>
  )
}
function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-mist p-4">
      <div className="text-[12px] text-muted">{k}</div>
      <div className="mt-0.5 font-semibold">{v}</div>
    </div>
  )
}
