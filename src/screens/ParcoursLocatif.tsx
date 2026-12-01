/**
 * Parcours locatif, lancé depuis le panneau du lot sur la Carte : 1 Candidat locataire · 2 Engagement de location ·
 * 3 Bail (pages de LocMate + Dépôt et indexation, Options, Tout est prêt) · 4 Avant l'entrée dans le bien.
 * Écrans, textes et règles repris du prototype « Parcours locatif », dans le style Monaco lumineux.
 * L'état est enregistré à chaque modification : « Revenir plus tard » ramène à la Carte, et l'on reprend au même endroit
 * depuis la Carte ou la fiche du bien. « Clôturer le parcours » active le bail : le lot passe « Loué ».
 */
import { MVP } from '../lib/edition'
import { AlertTriangle, Check, Plus, Sparkles, UploadCloud, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { contractHtml } from '../contracts/html'
import { engagementDoc, type Party } from '../contracts/engagement'
import type { Preneur } from '../contracts/libre'
import type { Doc } from '../data/types'
import { TODAY, addDays } from '../data/seed'
import { DEMO_ID_CANDIDAT, DEMO_ID_CANDIDAT_SOCIETE, isValid, newOwner, ownerName, ownerOk, ownersLabel, type OnbOwner } from '../domain/onboarding'
import { entreeItems, freshParcours, idKey, newCand, piecesOf, STEPS, stepNeeds, useParcours, type ParcoursState } from '../domain/parcours'
import { DatePick } from '../ui/DatePick'
import { lotParties, partyRows, repName, saveLotParty } from '../domain/party'
import { HABITATION, SHEET_KIND_LABEL } from '../domain/sheet'
import { eur, fmtDate } from '../lib/format'
import { lotStatusMeta } from '../lib/status'
import { useStore } from '../store/store'
import { Mate, Button, Input, Status, Symbol, Wordmark, cn } from '../ui/kit'
import { useSheet } from '../ui/PropertySheet'
import { LeaseGate } from './BailFlow'
import BailLibre, { partyToPreneur } from './BailLibre'
import { OwnerCard } from './NewProperty'

const SECT_LABEL: Record<string, string> = { libre: 'Secteur libre', protege: 'Secteur protégé', loi887: 'Secteur libéralisé' }
const dayLabel = () => {
  const s = new Date(TODAY + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const fmtLong = (d?: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const candTab = (o: OnbOwner, i: number) => ownerName(o) || `Candidat ${i + 1}`
const adrOf = (o: OnbOwner) => (o.type === 'societe' ? o.siege.trim() : [`${o.adrNum} ${o.adrVoie}`.trim(), [o.adrCp, o.adrVille].filter((x) => x.trim()).join(' ')].filter(Boolean).join(', '))
/** Candidat du parcours → preneur du bail (repris sans ressaisie). */
const toPreneur = (o: OnbOwner): Preneur => partyToPreneur(o)

/** Sans lot choisi (« + Nouveau › Bail ») : choix du lot ; sinon, le parcours du lot (repris là où il s'était arrêté). */
export default function ParcoursLocatif() {
  const [params] = useSearchParams()
  const lotId = params.get('lot') ?? ''
  return lotId ? <Parcours key={lotId} lotId={lotId} /> : <ChoixLot />
}

function Parcours({ lotId }: { lotId: string }) {
  const nav = useNavigate()
  const lot = useStore((s) => s.lots.find((l) => l.id === lotId))
  const building = useStore((s) => s.buildings.find((b) => b.id === lot?.buildingId))
  const owner = useStore((s) => s.owners.find((o) => o.id === lot?.ownerId))
  const mandate = useStore((s) => s.mandates.find((m) => m.ownerId === lot?.ownerId))
  const leases = useStore((s) => s.leases)
  const signLease = useStore((s) => s.signLease)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const addDocument = useStore((s) => s.addDocument)
  const sheet = useSheet(lotId || undefined)
  const saved = useParcours((s) => s.all[lotId])
  const saveState = useParcours((s) => s.save)
  const clearState = useParcours((s) => s.clear)
  const kind = lot?.sheet?.kind
  const bureau = !!kind && !HABITATION.includes(kind)
  const [S, setS] = useState<ParcoursState>(() => saved ?? freshParcours(lotId, bureau))
  const [big, setBig] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const owners = useStore((s) => s.owners)
  useEffect(() => {
    if (lot) saveState(S)
  }, [S]) // eslint-disable-line react-hooks/exhaustive-deps
  const up = (fn: (s: ParcoursState) => void) =>
    setS((x) => {
      const n = structuredClone(x)
      fn(n)
      return n
    })

  if (!lot || !building)
    return (
      <div className="luminous flex min-h-full items-center justify-center p-8 text-[15px]">
        Bien introuvable.{' '}
        <button onClick={() => nav('/')} className="ml-1 font-semibold text-brand">
          Retour à la Carte
        </button>
      </div>
    )

  const toMap = () => nav(`/?focus=${lot.id}`)
  const later = () => {
    saveState(S)
    toast({ title: 'Parcours enregistré', description: 'Reprenez-le depuis la Carte ou la fiche du bien, au même endroit.' })
    toMap()
  }
  const name = `${building.name} · lot ${lot.number}`
  const sector = sheet?.res.sector ?? null
  const m = lot.sheet?.mandat
  const mandatLabel = m ? `${m.type === 'gestion' ? 'Gestion' : 'Location seule'}, jusqu’au ${fmtDate(m.fin)}` : mandate ? `Gestion · ${mandate.ref}` : '—'
  const co = lot.sheet?.coOwners ?? []
  const proprio = co.length ? ownersLabel(co) : owner?.name ?? '—'
  const gestion = m ? m.type === 'gestion' : true
  const items = entreeItems(bureau)
  const needs = stepNeeds(S)
  const candLabel = ownersLabel(S.cand.list)
  const go = (step: number) => {
    up((s) => {
      s.step = step
      s.max = Math.max(s.max, step)
    })
    window.scrollTo({ top: 0 })
  }
  /** Remplir pour tester : complète l'étape en cours avec des données fictives (champs vides seulement). */
  const fillDemo = () => {
    up((s) => {
      if (s.step === 1)
        s.cand.list.forEach((c, i) => {
          if (!ownerOk(c)) Object.assign(c, (c.type === 'societe' ? DEMO_ID_CANDIDAT_SOCIETE : DEMO_ID_CANDIDAT)[i % (c.type === 'societe' ? 1 : 2)])
          if (c.type === 'societe' && !repName(c.rep)) Object.assign(c, { rep: DEMO_ID_CANDIDAT_SOCIETE[0].rep, repNom: DEMO_ID_CANDIDAT_SOCIETE[0].repNom, repQualite: DEMO_ID_CANDIDAT_SOCIETE[0].repQualite })
          if (c.type === 'personne') for (const [k, v] of Object.entries(DEMO_ID_CANDIDAT[i % 2])) if (!String((c as unknown as Record<string, unknown>)[k] ?? '').trim()) (c as unknown as Record<string, unknown>)[k] = v
          c.idRead = true
          const who = (ownerName(c) || 'candidat').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '.')
          if (!c.email.trim()) c.email = `${who}@exemple.com`
          if (!c.tel.trim()) c.tel = '+33 6 12 34 56 78'
          if (c.type !== 'societe' && !c.prof.trim()) c.prof = 'Cadre financier'
          s.cand.pieces[i] = { ...Object.fromEntries(piecesOf(c, s.cand.extra?.[i]).map(([k]) => [k, `${k}_${who}.pdf`])), ...(s.cand.pieces[i] ?? {}) }
        })
      if (s.step === 2) {
        // Bailleurs : on complète les champs encore vides de leurs fiches (source unique), dont le représentant d'une société
        lotParties(lot, useStore.getState().owners).forEach((p, i) => {
          const x = { ...p.identity }
          if (x.type === 'societe' && !repName(x.rep)) x.rep = { civ: 'Monsieur', nom: 'Gallo', prenom: 'Thomas', ne: '1969-05-12', lieu: 'Monaco', nat: 'monégasque', qualite: 'Gérant' }
          if (x.type === 'personne') {
            if (!x.ne) x.ne = '1965-04-08'
            if (!x.lieu) x.lieu = 'Monaco'
            if (!x.nat) x.nat = 'monégasque'
          }
          saveLotParty(lot, i, x)
        })
        if (!s.eng.dateSignature) s.eng.dateSignature = TODAY
        if (!s.eng.date) s.eng.date = addDays(TODAY, 14)
        if (!s.eng.montant) s.eng.montant = String(lot.rent || '')
        if (s.eng.sub === 1) (s.eng.signe = true), (s.eng.paye = true)
      }
      if (s.step === 4) {
        const docs = (s.docs ??= {})
        items.forEach((x) => void (docs[x.k] ||= `${x.doc.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-')}.pdf`))
        items.forEach((x) => void (s.cles[x.k] = true))
        if (!s.cles.nbCles) s.cles.nbCles = '3'
        if (!s.cles.nbBadges) s.cles.nbBadges = '1'
        if (!s.cles.desc) s.cles.desc = '2 clés porte palière, 1 clé boîte aux lettres, 1 badge parking'
        s.cles.remise = true
      }
    })
    toast({ title: 'Données de test ajoutées', description: 'Étape remplie avec des informations fictives · vous pouvez tout modifier' })
  }
  const demoBtn = (
    <Button size="sm" variant="ghost" icon={<Sparkles size={14} />} onClick={fillDemo} data-testid="parcours-demo-fill">
      Remplir pour tester
    </Button>
  )
  /** Clôture : le bail est activé (lot « Loué »), les documents rejoignent le dossier, puis la Carte joue la cinématique radar. */
  const finish = () => {
    const lease = leases.find((l) => l.id === S.bail?.leaseId)
    if (lease && lease.status !== 'actif') signLease(lease.id)
    const KIND: Record<string, Doc['kind']> = { assurance: 'Attestation assurance', smeg: 'Document du bien', enregistrement: 'Bail', edl: 'État des lieux' }
    items.forEach((x) => {
      const f = S.docs?.[x.k]
      if (f) addDocument({ name: f, kind: KIND[x.k], lotId: lot.id, ownerId: lot.ownerId || undefined, tenantId: lease?.tenantId, leaseId: lease?.id, date: TODAY, size: '—', status: 'recu' })
    })
    addEvent({ date: TODAY, lotId: lot.id, kind: 'bail', label: `Parcours locatif terminé${S.cles.remise ? ` · clés remises à ${candLabel || 'le locataire'}` : ''}`, actor: 'Camille Rinaldi' })
    clearState(lot.id)
    nav(`/?focus=${lot.id}&radar=1`)
  }

  // ── Étape 3 : le bail (plein écran, contrat à côté) ──
  if (S.step === 3) {
    const res = sheet?.res
    const blocked = !res || !lot.ownerId || res.gate === 'no_sector' || res.gate === 'not_ready'
    if (blocked && !S.bail) return <LeaseGate lotId={lot.id} res={res!} name={`${building.name} · ${lot.number}`} onBack={() => go(2)} kicker="Parcours locatif · Bail" />
    const provisional = bureau ? 'bureau' : sector === 'protege' || sector === 'loi887' ? sector : undefined
    return (
      <BailLibre
        key={lot.id}
        lotId={lot.id}
        provisional={provisional}
        initialPreneurs={S.cand.list.map(toPreneur)}
        onBack={() => up((s) => void ((s.step = 2), (s.eng.sub = s.eng.sent ? 1 : 0)))}
        parcours={{ sent: S.bail, onSent: (b) => up((s) => void (s.bail = b)), onContinue: () => go(4), onLater: later }}
      />
    )
  }

  // ── Étape 2 · Engagement : « Vérifiez l'engagement » (informations à gauche, modèle à droite), puis « Engagement envoyé » ──
  if (S.step === 2) {
    const parties = lotParties(lot, owners)
    const bailleurs: Party[] = parties.length ? parties.map((p) => p.identity) : [{ type: owner?.kind ?? 'personne', label: owner?.name ?? '' }]
    const montant = +String(S.eng.montant ?? '').replace(',', '.') || 0
    const doc = engagementDoc({
      bailleurs,
      candidats: S.cand.list,
      bien: name,
      quartier: building.quartier,
      secteur: sector ? SECT_LABEL[sector].toLowerCase() : bureau ? 'bail à usage de bureau' : 'secteur à définir',
      loyer: lot.rent > 0 ? eur(lot.rent) : '',
      charges: lot.charges > 0 ? eur(lot.charges) : '',
      date: S.eng.date,
      dateSignature: S.eng.dateSignature ?? '',
      montant: montant > 0 ? eur(montant) : '',
    })
    const html = contractHtml(doc)
    const sh = lot.sheet ?? {}
    const M = <span className="text-[13px] font-semibold text-warn">à renseigner</span>
    const V = (v?: string | number | null) => (v === undefined || v === null || String(v).trim() === '' ? M : String(v))
    const annex = (on?: boolean, a?: { numero: string; lot: string; etage: number | null }) => (on && a ? `Oui · n° ${a.numero}${a.lot ? ` · lot ${a.lot}` : ''}${a.etage !== null ? ` · étage ${a.etage}` : ''}` : on === false ? 'Non' : M)
    const toFiche = () => nav(`/biens/${lot.id}?tab=fiche`)
    // Une partie : identité complète (mêmes champs et même ordre que « Nouveau bien sous gestion »), modifiable sur place
    const party = (o: OnbOwner, title: string, n: number, key: string, save: (x: OnbOwner) => void, kind: 'bailleur' | 'cand') => {
      if (editing === key)
        return (
          <div key={key} className="card p-3">
            <OwnerCard o={o} i={0} n={1} kind={kind} title={title} showPart={kind === 'bailleur' && n > 1} onChange={(x) => save({ ...o, ...x })} />
            <Button size="sm" className="mt-2" onClick={() => setEditing(null)} data-testid={`done-${key}`}>
              Terminé
            </Button>
          </div>
        )
      const rows: [string, ReactNode][] = partyRows(o, fmtLong).map(([k, v]) => [k, V(v)])
      if (o.email?.trim()) rows.push(['E-mail', o.email])
      if (o.tel?.trim()) rows.push(['Téléphone', o.tel])
      if (o.type !== 'societe' && o.prof?.trim()) rows.push(['Profession', o.prof])
      if (o.part && n > 1) rows.push(['Part', `${o.part} %`])
      return <RecapCard key={key} title={title} rows={rows} onEdit={() => setEditing(key)} testid={`recap-${key}`} />
    }
    const sentPage = S.eng.sub === 1
    const send = () => {
      if (needs.length) return
      up((s) => void ((s.eng.sent = true), (s.eng.sub = 1)))
      addEvent({ date: TODAY, lotId: lot.id, kind: 'bail', label: `Engagement de location envoyé à la signature · ${candLabel}`, actor: 'Camille Rinaldi' })
      window.scrollTo({ top: 0 })
    }
    return (
      <div className="luminous flex min-h-full flex-col" data-testid={sentPage ? 'eng-sent' : 'eng-review'}>
        <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
          <div className="flex items-center gap-2.5">
            <Symbol size={32} beside />
            <Wordmark className="text-[17px]" />
          </div>
          <div className="hidden text-[13px] text-muted sm:block">
            Carte <span className="text-faint">›</span> <b className="text-ink">Parcours locatif</b>
          </div>
          <div className="mx-auto flex gap-1.5" aria-label="Avancement">
            <i className="h-1.5 w-10 rounded-full bg-ok" />
            <i className="h-1.5 w-10 rounded-full bg-brand" />
            <i className="h-1.5 w-10 rounded-full bg-line" />
            <i className="h-1.5 w-10 rounded-full bg-line" />
          </div>
          <span className="hidden text-[13px] font-medium text-muted sm:block">Étape 2 sur 4 · {sentPage ? 'Engagement envoyé' : 'Rédaction'}</span>
          {demoBtn}
          <Button size="sm" onClick={later} data-testid="later-eng">
            Revenir plus tard
          </Button>
        </header>
        {sentPage ? (
          <div className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-16 sm:px-6">
            <div className="text-[13px] font-semibold text-brand">Engagement de location · Envoyé</div>
            <h1 className="mt-1 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Engagement envoyé</h1>
            <p className="mt-2 text-[15px] text-muted">L’engagement a été envoyé aux parties pour signature. Indiquez ci-dessous quand il est signé et que le candidat a payé le montant prévu.</p>
            <div className="card mt-6 divide-y divide-line px-5">
              {[
                ['Bien', name],
                ['Candidat', candLabel || '—'],
                ['Date de signature de l’engagement locatif', S.eng.dateSignature ? fmtDate(S.eng.dateSignature) : '—'],
                ['Date limite du bail', S.eng.date ? fmtDate(S.eng.date) : '—'],
                ['Montant à verser', montant > 0 ? eur(montant) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5 text-[14px]">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <Chk on={S.eng.signe} onChange={(v) => up((s) => void (s.eng.signe = v))} label="Engagement signé par les parties" testid="eng-signe" />
              <Chk on={!!S.eng.paye} onChange={(v) => up((s) => void (s.eng.paye = v))} label={`Montant${montant > 0 ? ` de ${eur(montant)}` : ''} payé par le candidat`} desc="Le montant défini dans l’engagement." testid="eng-paye" />
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#e6eaf2] pt-5">
              <Button onClick={() => up((s) => void (s.eng.sub = 0))} data-testid="eng-back">
                ← Revoir l’engagement
              </Button>
              <span className="min-w-0 flex-1 text-[13px] text-muted">{needs.length ? <>Pour continuer : <b className="text-ink">{needs.join(', ')}</b></> : 'Tout est en ordre pour cette étape.'}</span>
              <Button variant="brand" size="lg" disabled={needs.length > 0} onClick={() => go(3)} data-testid="eng-continue">
                Continuer →
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto grid w-full max-w-[1240px] flex-1 items-start gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[minmax(0,460px)_1fr]">
            <section className="space-y-3">
              <div className="text-[13px] font-semibold text-brand">Étape 2 sur 4 · Engagement de location</div>
              <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">Vérifiez l’engagement</h1>
              <div className="mt-3"><Mate width={70} mood="clin" /></div>
              <p className="text-[15px] text-muted">L’engagement est prérempli avec les informations du dossier. Choisissez les deux dates, contrôlez-le à droite, puis envoyez-le à la signature.</p>
              <div className="card space-y-3 p-4" data-testid="eng-form">
                <span className="text-[13px] font-bold tracking-wide text-muted uppercase">L’engagement</span>
                <DatePick label="Date de signature de l’engagement locatif" value={S.eng.dateSignature ?? ''} onChange={(v) => up((s) => void (s.eng.dateSignature = v))} testid="date-signature" />
                <DatePick label="Date limite de signature du bail" value={S.eng.date} min={S.eng.dateSignature || undefined} onChange={(v) => up((s) => void (s.eng.date = v))} testid="date-limite" />
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-muted">Montant versé par le candidat à la signature</span>
                  <Input type="number" min={0} step="any" inputMode="decimal" value={S.eng.montant ?? ''} onChange={(e) => up((s) => void (s.eng.montant = e.target.value))} suffix="€" aria-label="Montant versé par le candidat" className="[appearance:textfield] [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none" data-testid="montant" />
                </label>
                {[
                  ['Loyer mensuel', lot.rent > 0 ? eur(lot.rent) : M],
                  ['Charges', lot.charges > 0 ? eur(lot.charges) : M],
                  ['Dépôt de garantie', sh.finance?.depot ? eur(sh.finance.depot) : M],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between gap-4 border-t border-[#f1f3f8] pt-2 text-[14px]">
                    <span className="text-muted">{k}</span>
                    <span className="text-right font-semibold">{v}</span>
                  </div>
                ))}
              </div>
              <RecapCard
                title="Le bien"
                onEdit={toFiche}
                rows={[
                  ['Type', V(kind ? SHEET_KIND_LABEL[kind] : lot.type)],
                  ['Bien', name],
                  ['Quartier', V(building.quartier)],
                  ['Immeuble', V(building.address)],
                  ['N° de l’appartement', V(lot.number)],
                  ['Lot de copropriété', V(sh.lotCopro)],
                  ['Étage', V(lot.floor)],
                  ['Nombre de pièces', V(lot.rooms)],
                  ['Composition', V(sh.composition)],
                  ['Cave', annex(sh.hasCave, sh.cave)],
                  ['Parking', annex(sh.hasParking, sh.parking)],
                  ['Secteur', sector ? SECT_LABEL[sector].replace('Secteur ', '').replace(/^./, (c) => c.toUpperCase()) : bureau ? 'Bureau' : M],
                  ['Mandat', mandatLabel],
                ]}
              />
              {parties.length
                ? parties.map((p, i) => party(p.identity, parties.length > 1 ? `Le bailleur ${i + 1}` : 'Le bailleur', parties.length, `bailleur-${i}`, (x) => saveLotParty(lot, i, x), 'bailleur'))
                : party({ ...newOwner(), nom: owner?.name ?? '' }, 'Le bailleur', 1, 'bailleur-0', () => {}, 'bailleur')}
              {S.cand.list.map((o, i) => party(o, S.cand.list.length > 1 ? `Le candidat locataire ${i + 1}` : 'Le candidat locataire', S.cand.list.length, `cand-${i}`, (x) => up((st) => void Object.assign(st.cand.list[i], x)), 'cand'))}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button onClick={() => go(1)} data-testid="eng-prev">
                  Précédent
                </Button>
                <span className="min-w-0 flex-1 text-[13px] text-muted">{needs.length > 0 && <>Pour continuer : <b className="text-ink">{needs.join(', ')}</b></>}</span>
                <Button variant="brand" size="lg" disabled={needs.length > 0} onClick={send} data-testid="eng-send">
                  Envoyer l’engagement à la signature ✉
                </Button>
              </div>
            </section>
            <aside className="card overflow-hidden lg:sticky lg:top-4">
              <div className="flex items-center justify-between border-b border-[#eef1f6] px-5 py-3">
                <span className="text-[13px] font-bold tracking-wide text-muted uppercase">Engagement prérempli</span>
                <button onClick={() => setBig(true)} className="text-[13px] font-semibold text-brand">
                  ↗ Agrandir
                </button>
              </div>
              <iframe title="Engagement prérempli" srcDoc={html} className="h-[72vh] w-full bg-mist" data-testid="eng-doc" />
            </aside>
          </div>
        )}
        {big && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4" onClick={() => setBig(false)}>
            <div className="flex h-[94vh] w-full max-w-[900px] flex-col" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setBig(false)} className="mb-2.5 self-end rounded-full bg-white px-4 py-2 text-[13.5px] font-semibold">
                Réduire ×
              </button>
              <iframe title="Engagement" srcDoc={html} className="w-full flex-1 rounded-2xl bg-white" />
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Étapes 1 et 4 : panneau latéral et page de travail ──
  const pct = Math.round((Math.min(Math.max(S.max - 1, 0), 4) / 4) * 100)
  const last = S.step === 4
  return (
    <div className="luminous flex min-h-full flex-col" data-testid="parcours-locatif">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="hidden text-[13px] text-muted sm:block">
          Carte <span className="text-faint">›</span> <b className="text-ink">Parcours locatif</b>
        </div>
        <div className="flex-1" />
        {demoBtn}
        <Button size="sm" onClick={later} data-testid="later-top">
          Revenir plus tard
        </Button>
        <button onClick={later} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Fermer">
          <X size={19} />
        </button>
      </header>
      <div className="mx-auto grid w-full max-w-[1120px] flex-1 items-start gap-6 px-4 pt-2 pb-16 sm:px-6 lg:grid-cols-[300px_1fr]">
        <aside className="card p-5 lg:sticky lg:top-6" data-testid="parcours-side">
          <div className="text-[13px] font-medium text-muted">{dayLabel()}</div>
          <div className="mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">Parcours locatif.</div>
          <div className="mt-1 text-[13px] text-muted">
            Étape {S.step} sur 4 · {STEPS[S.step - 1].t}
          </div>
          <div className="mt-4 rounded-2xl bg-navy p-4 text-white">
            <div className="flex justify-between text-[12px] font-semibold tracking-wide text-white/60 uppercase">
              <span>Dossier en cours</span>
              <span>{building.quartier}</span>
            </div>
            <div className="mt-1 text-[16px] font-bold">{name}</div>
            <div className="text-[13px] text-white/70">{sector ? SECT_LABEL[sector] : bureau ? 'Bureau' : 'Secteur à définir'}</div>
            <span className="mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] font-semibold">{gestion ? 'Bien sous gestion' : 'Location seule'}</span>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-white/60">Propriétaire</dt>
              <dd className="min-w-0 truncate">{proprio}</dd>
              <dt className="text-white/60">Mandat</dt>
              <dd>{mandatLabel}</dd>
              <dt className="text-white/60">Loyer</dt>
              <dd>{lot.rent > 0 ? eur(lot.rent) : '—'}</dd>
              {candLabel && (
                <>
                  <dt className="text-white/60">Candidat</dt>
                  <dd className="min-w-0 truncate">{candLabel}</dd>
                </>
              )}
            </dl>
            <div className="mt-4 flex items-center justify-between text-[12px] text-white/70">
              <span>Avancement</span>
              <b className="text-white">{pct} %</b>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
              <i className="block h-full rounded-full bg-sky transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="mt-5 text-[12px] font-semibold tracking-wide text-muted uppercase">Étapes</div>
          <ol className="mt-2 space-y-1">
            {STEPS.map((st, i) => {
              const n = i + 1
              const done = n < S.max
              const cur = n === S.step
              return (
                <li key={st.t}>
                  <button disabled={n > S.max} onClick={() => go(n)} className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left disabled:opacity-60', cur && 'bg-frost')} aria-current={cur ? 'step' : undefined}>
                    <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full', done ? 'bg-ok text-white' : cur ? 'border-2 border-brand bg-white' : 'border border-line-strong bg-white')}>{done && <Check size={12} strokeWidth={3} />}</span>
                    <span className="min-w-0 flex-1 text-[14px] font-semibold">{st.t}</span>
                    {done ? <span className="text-[12px] text-ok">{st.done}</span> : cur ? <span className="text-[12px] text-brand">En cours</span> : null}
                  </button>
                </li>
              )
            })}
          </ol>
        </aside>

        <main className="card min-w-0 p-5 sm:p-6">
          {S.step === 1 && <StepCandidat S={S} up={up} />}
          {S.step === 4 && <StepCles S={S} up={up} items={items} />}
          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#e6eaf2] pt-5">
            <Button onClick={() => (S.step === 1 ? toMap() : go(S.step - 1))} data-testid="prev">
              Précédent
            </Button>
            <span className="min-w-0 flex-1 text-[13px] text-muted" data-testid="needs">
              {needs.length ? (
                <>
                  Pour continuer : <b className="text-ink">{needs.slice(0, 4).join(', ')}{needs.length > 4 ? ` et ${needs.length - 4} autre(s)` : ''}</b>
                </>
              ) : (
                'Tout est en ordre pour cette étape.'
              )}
            </span>
            <Button
              variant="brand"
              size="lg"
              disabled={needs.length > 0}
              onClick={() => (last ? finish() : go(S.step + 1))}
              data-testid={last ? 'finish' : 'next'}
            >
              {last ? 'Clôturer le parcours' : 'Continuer'}
            </Button>
          </div>
        </main>
      </div>
    </div>
  )
}

type Up = (fn: (s: ParcoursState) => void) => void
const Head = ({ k, t, l }: { k: string; t: string; l: string }) => (
  <>
    <div className="text-[13px] font-semibold text-brand">{k}</div>
    <h1 className="mt-1 text-[32px] leading-[1.1] font-extrabold tracking-[-0.035em]">{t}</h1>
    <p className="mt-2 text-[15px] text-muted">{l}</p>
  </>
)

// ── Choix du lot (avant l'étape 1, non numéroté) ───────────────────
function ChoixLot() {
  const nav = useNavigate()
  const [, setParams] = useSearchParams()
  const lots = useStore((s) => s.lots)
  const buildings = useStore((s) => s.buildings)
  const owners = useStore((s) => s.owners)
  const editProperty = useStore((s) => s.editProperty)
  const toast = useStore((s) => s.toast)
  const parcours = useParcours((s) => s.all)
  const [q, setQ] = useState('')
  const [renew, setRenew] = useState<string | null>(null)
  const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const rows = lots
    .map((l) => ({ l, b: buildings.find((x) => x.id === l.buildingId)!, o: owners.find((x) => x.id === l.ownerId) }))
    .filter(({ l, b, o }) => b && (q.trim() ? norm(`${b.name} ${l.number} ${b.quartier} ${o?.name ?? ''}`).includes(norm(q)) : ['vacant', 'preavis', 'preparation'].includes(l.status) || !!parcours[l.id]))
    .sort((x, y) => +!!parcours[y.l.id] - +!!parcours[x.l.id] || x.b.name.localeCompare(y.b.name))
    .slice(0, 40)
  const pick = (id: string) => {
    const l = lots.find((x) => x.id === id)!
    if (mandateExpired(l.sheet?.mandat?.fin)) return setRenew(id)
    setParams({ lot: id })
  }
  const rl = renew ? lots.find((x) => x.id === renew) : undefined
  const rb = rl ? buildings.find((x) => x.id === rl.buildingId) : undefined
  return (
    <div className="luminous flex min-h-full flex-col" data-testid="choix-lot">
      <header className="flex h-20 shrink-0 items-center gap-4 px-6 md:px-10">
        <div className="flex items-center gap-2.5">
          <Symbol size={32} beside />
          <Wordmark className="text-[17px]" />
        </div>
        <div className="hidden text-[13px] text-muted sm:block">
          À louer <span className="text-faint">›</span> <b className="text-ink">Parcours locatif</b>
        </div>
        <div className="flex-1" />
        <button onClick={() => nav(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-white" aria-label="Fermer">
          <X size={19} />
        </button>
      </header>
      <div className="mx-auto grid w-full max-w-[1120px] flex-1 items-start gap-6 px-4 pt-2 pb-16 sm:px-6 lg:grid-cols-[300px_1fr]">
        <aside className="card p-5 lg:sticky lg:top-6">
          <div className="text-[13px] font-medium text-muted">{dayLabel()}</div>
          <div className="mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.02em]">Parcours locatif.</div>
          <div className="mt-1 text-[13px] text-muted">Choix du lot</div>
          <div className="mt-4 rounded-2xl bg-navy p-4 text-white">
            <div className="text-[12px] font-semibold tracking-wide text-white/60 uppercase">Dossier en cours</div>
            <div className="mt-1 text-[16px] font-bold">Aucun lot choisi</div>
            <div className="text-[13px] text-white/70">Choisissez un lot pour ouvrir le dossier.</div>
            <div className="mt-4 flex items-center justify-between text-[12px] text-white/70">
              <span>Avancement</span>
              <b className="text-white">0 %</b>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-white/15" />
          </div>
          <div className="mt-5 text-[12px] font-semibold tracking-wide text-muted uppercase">Étapes</div>
          <ol className="mt-2 space-y-1">
            {STEPS.map((st) => (
              <li key={st.t} className="flex items-center gap-3 rounded-xl px-2 py-2 opacity-60">
                <span className="h-5 w-5 shrink-0 rounded-full border border-line-strong bg-white" />
                <span className="text-[14px] font-semibold">{st.t}</span>
              </li>
            ))}
          </ol>
        </aside>
        <main className="card min-w-0 p-5 sm:p-6">
          {rl && rb ? (
            <div data-testid="renew">
              <Head k="Parcours locatif · Choix du lot" t="Le mandat est expiré" l={`${rb.name} · lot ${rl.number} · mandat échu le ${fmtDate(rl.sheet!.mandat!.fin)}.`} />
              <div className="mt-6 rounded-2xl bg-crit-bg px-4 py-4 text-[14px]" role="alert">
                <b className="text-crit">Le bien ne peut pas être reloué avant le renouvellement du mandat.</b>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="brand"
                    onClick={() => {
                      const d = new Date(TODAY + 'T12:00:00')
                      d.setFullYear(d.getFullYear() + 3)
                      editProperty(rl.id, { sheet: { mandat: { ...rl.sheet!.mandat!, fin: d.toISOString().slice(0, 10) } } })
                      toast({ title: 'Mandat renouvelé pour 3 ans', description: 'Simulation · le parcours locatif peut commencer.' })
                      setRenew(null)
                      setParams({ lot: rl.id })
                    }}
                  >
                    Renouveler le mandat pour 3 ans (simulation)
                  </Button>
                  <Button onClick={() => setRenew(null)}>Retour à la recherche</Button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <Head k="Parcours locatif · Choix du lot" t="Quel lot souhaitez-vous louer ?" l="Recherchez un lot déjà sous gestion : on contrôle son mandat, puis le parcours locatif commence au candidat locataire." />
              <Input className="mt-6" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Immeuble, lot, propriétaire" aria-label="Rechercher un lot" />
              <div className="mt-3 space-y-2" data-testid="lot-list">
                {rows.map(({ l, b, o }) => {
                  const m = l.sheet?.mandat
                  const sec = l.regime === 'libre' || l.regime === 'protege' || l.regime === 'loi887' ? SECT_LABEL[l.regime] : 'Secteur à définir'
                  const p = parcours[l.id]
                  return (
                    <button key={l.id} onClick={() => pick(l.id)} className="w-full rounded-2xl border border-[#e6eaf2] bg-white px-4 py-3 text-left transition hover:border-brand/40 hover:bg-frost/40" data-testid={`lot-${l.id}`}>
                      <span className="flex items-baseline justify-between gap-3">
                        <b className="text-[15px]">
                          {b.name} · lot {l.number}
                        </b>
                        <span className="text-[13px] text-muted">{b.quartier}</span>
                      </span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {lotStatusMeta[l.status].label} · {o?.name ?? 'Propriétaire à choisir'} · {l.rent > 0 ? eur(l.rent) : '—'}
                      </span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        <Status tone="neutral">{sec}</Status>
                        {m && !isValid(m.fin) ? <Status tone="crit">Mandat expiré</Status> : <Status tone="ok">Mandat valide</Status>}
                        {m?.type === 'location' && <Status tone="brand">Location seule</Status>}
                        {p && <Status tone="warn">{`Parcours en cours · étape ${p.step} sur 4`}</Status>}
                      </span>
                    </button>
                  )
                })}
                {rows.length === 0 && <p className="text-[14px] text-muted">Aucun lot ne correspond à cette recherche.</p>}
              </div>
              <div className="mt-5 rounded-2xl bg-frost px-4 py-3 text-[14px] text-body">
                <b>Le lot n’apparaît pas ?</b> Il n’est pas encore sous gestion. Créez-le d’abord dans « Nouveau bien sous gestion » (fiche du bien et mandat), puis revenez lancer le parcours locatif.
                <div className="mt-3">
                  <Button variant="brand" size="sm" onClick={() => nav('/nouveau-bien')}>
                    Nouveau bien sous gestion
                  </Button>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

// ── 1 · Candidat locataire ─────────────────────────────────────────
function StepCandidat({ S, up }: { S: ParcoursState; up: Up }) {
  const [readIdx, setReadIdx] = useState(0)
  const t = Math.min(Math.max(S.cand.tab || 0, 0), S.cand.list.length - 1)
  const o = S.cand.list[t]
  const P = S.cand.pieces[t] ?? {}
  const [extra, setExtra] = useState<string | null>(null)
  const count = (i: number) => {
    const c = S.cand.list[i]
    const p = S.cand.pieces[i] ?? {}
    const L = piecesOf(c, S.cand.extra?.[i])
    return `${L.filter(([k]) => p[k] || (k === idKey(c) && c.idRead)).length} / ${L.length}`
  }
  return (
    <div data-testid="step-candidat">
      <Head k="Étape 1 sur 4" t="Candidat locataire" l="Constituez le dossier du candidat retenu. Demandez uniquement les pièces nécessaires." />
      <div className="mt-6 space-y-3">
        {S.cand.list.map((c, i) => (
          <OwnerCard
            key={i}
            kind="cand"
            o={c}
            i={i}
            n={S.cand.list.length}
            onChange={(x) =>
              up((s) => {
                // Changer de type (personne / société) remet à zéro ses pièces et la lecture de la pièce
                if (x.type && x.type !== s.cand.list[i].type) {
                  s.cand.pieces[i] = {}
                  s.cand.list[i].idRead = false
                }
                Object.assign(s.cand.list[i], x)
              })
            }
            onDel={() =>
              up((s) => {
                const n0 = s.cand.list.length
                const P2: Record<number, Record<string, string>> = {}
                s.cand.list.splice(i, 1)
                for (let k = 0; k < n0; k++) if (k !== i) P2[k < i ? k : k - 1] = s.cand.pieces[k] ?? {}
                s.cand.pieces = P2
                if (!s.cand.list.length) (s.cand.list = [newCand()]), (s.cand.pieces = {})
                s.cand.tab = Math.min(s.cand.tab, s.cand.list.length - 1)
              })
            }
            onRead={() => {
              const l = c.type === 'societe' ? DEMO_ID_CANDIDAT_SOCIETE : DEMO_ID_CANDIDAT
              up((s) => void Object.assign(s.cand.list[i], l[(i + readIdx) % l.length], { idRead: true }))
              setReadIdx((n) => n + 1)
            }}
          />
        ))}
      </div>
      <button onClick={() => up((s) => void ((s.cand.list.push(newCand())), (s.cand.tab = s.cand.list.length - 1)))} className="mt-3 flex h-10 items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 text-[14px] font-semibold text-ink hover:border-brand hover:text-brand" data-testid="cand-add">
        <Plus size={16} /> Ajouter un candidat
      </button>

      <div className="mt-8 text-[12px] font-semibold tracking-wide text-muted uppercase">Pièces du dossier</div>
      <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Candidats">
        {S.cand.list.map((c, i) => (
          <button key={i} role="tab" aria-selected={i === t} onClick={() => up((s) => void (s.cand.tab = i))} className={cn('h-9 rounded-xl border px-3 text-[14px] font-semibold transition', i === t ? 'border-brand bg-[#eef4ff] text-electric' : 'border-[#dfe4ee] bg-white text-ink hover:border-line-strong')} data-testid={`cand-tab-${i}`}>
            {candTab(c, i)} · {count(i)}
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-2" role="tabpanel" data-testid="pieces">
        {piecesOf(o, S.cand.extra?.[t]).map(([k, l]) => {
          const fn = P[k]
          const auto = k === idKey(o) && o.idRead && !fn
          const custom = (S.cand.extra?.[t] ?? []).some((x) => x.k === k)
          return (
            <div key={k} className="flex items-center gap-2">
              <label className={cn('flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3', auto || fn ? 'border-ok/30 bg-ok-bg/40' : 'border-dashed border-line-strong bg-white hover:border-brand')} data-testid={`piece-${k}`}>
                <input type="file" className="sr-only" aria-label={`Ajouter : ${l}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) up((s) => void (s.cand.pieces[t] = { ...(s.cand.pieces[t] ?? {}), [k]: f.name })) }} />
                {auto || fn ? <Check size={18} className="shrink-0 text-ok" strokeWidth={3} /> : <UploadCloud size={18} className="shrink-0 text-brand" />}
                <span className="min-w-0">
                  <b className="block text-[14px]">
                    {l}
                    {auto || fn ? ' ✓' : ''}
                  </b>
                  <small className="text-[12.5px] text-muted">{auto ? 'Lue pour renseigner la fiche · déjà au dossier' : fn ? `${fn} · Ajoutée · cliquez pour remplacer` : 'Facultatif · cliquez pour ajouter'}</small>
                </span>
              </label>
              {custom && (
                <button onClick={() => up((s) => { s.cand.extra![t] = s.cand.extra![t].filter((x) => x.k !== k); if (s.cand.pieces[t]) delete s.cand.pieces[t][k] })} className="px-2 text-[13px] font-semibold text-muted hover:text-crit" aria-label={`Retirer la pièce ${l}`}>
                  Retirer
                </button>
              )}
            </div>
          )
        })}
        {extra === null ? (
          <button onClick={() => setExtra('')} className="flex h-10 items-center gap-2 rounded-xl border border-dashed border-line-strong px-4 text-[14px] font-semibold text-ink hover:border-brand hover:text-brand" data-testid="piece-add">
            <Plus size={16} /> Pièce en plus
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3" data-testid="piece-new">
            <Input autoFocus value={extra} onChange={(e) => setExtra(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && extra.trim() && (up((s) => void ((s.cand.extra ??= {})[t] = [...(s.cand.extra[t] ?? []), { k: `x${Date.now()}`, l: extra.trim() }])), setExtra(null))} placeholder="Nom de la pièce (ex. Avis d’imposition)" aria-label="Nom de la pièce" className="min-w-[240px] flex-1" />
            <Button variant="brand" disabled={!extra.trim()} onClick={() => (up((s) => void ((s.cand.extra ??= {})[t] = [...(s.cand.extra[t] ?? []), { k: `x${Date.now()}`, l: extra.trim() }])), setExtra(null))} data-testid="piece-new-add">
              Ajouter
            </Button>
            <Button variant="ghost" onClick={() => setExtra(null)}>
              Annuler
            </Button>
          </div>
        )}
      </div>
      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-crit/30 bg-crit-bg px-4 py-3 text-[14px] font-semibold text-crit" role="alert" data-testid="conformite">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        Pour toute location dépassant un loyer mensuel hors charges de 10 000 €, l’agence est obligée de faire un contrôle de conformité.
      </div>
    </div>
  )
}

// ── 4 · Avant l'entrée dans le bien ────────────────────────────────
function StepCles({ S, up, items }: { S: ParcoursState; up: Up; items: { k: string; t: string; doc: string }[] }) {
  const C = S.cles
  const D = S.docs ?? {}
  const txt = (k: string) => (typeof C[k] === 'string' ? (C[k] as string) : '')
  const setDoc = (k: string, name: string | null) => up((s) => void (name ? ((s.docs ??= {})[k] = name) : s.docs && delete s.docs[k]))
  // Un point est fait quand il est coché ; le document est indépendant (l'ajouter ne coche rien, cocher ne touche pas au document)
  const done = items.filter((x) => !!C[x.k]).length + (C.remise ? 1 : 0)
  return (
    <div data-testid="step-cles">
      <Head k="Étape 4 sur 4" t="Avant l’entrée dans le bien" l="Les points à suivre avant l’entrée du locataire. Aucun n’est bloquant : ajoutez les documents au fur et à mesure, même plus tard." />
      <div className="mt-2 text-[13px] text-muted">
        {done} point{done > 1 ? 's' : ''} sur {items.length + 1}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((x) => {
          const f = D[x.k]
          const pick = (
            <input type="file" className="sr-only" aria-label={`${f ? 'Remplacer' : 'Ajouter'} : ${x.doc}`} onChange={(e) => { const file = e.target.files?.[0]; if (file) setDoc(x.k, file.name) }} />
          )
          return (
            <div key={x.k} className={cn('rounded-2xl border p-4', C[x.k] ? 'border-ok/30 bg-ok-bg/40' : 'border-[#e6eaf2] bg-white')} data-testid={`entree-${x.k}`}>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={!!C[x.k]} onChange={(e) => up((s) => void (s.cles[x.k] = e.target.checked))} className="h-4 w-4 accent-[#1f6bff]" data-testid={`entree-${x.k}-check`} />
                <b className="text-[15px]">{x.t}</b>
              </label>
              <div className="mt-1 text-[13px] text-muted">{x.doc}</div>
              {f ? (
                <>
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[13px] font-semibold text-ok" data-testid={`entree-${x.k}-file`}>
                    <Check size={14} strokeWidth={3} className="shrink-0" />
                    <span className="truncate">{f}</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <label className="lm-btn inline-flex h-8 cursor-pointer items-center rounded-xl border border-[#dfe4ee] bg-white px-3 text-[13px] font-semibold hover:border-[#bcd0f7]">
                      {pick}
                      Remplacer
                    </label>
                    <Button size="sm" variant="ghost" onClick={() => setDoc(x.k, null)} data-testid={`entree-${x.k}-remove`}>
                      Retirer
                    </Button>
                  </div>
                </>
              ) : (
                <label className="lm-btn mt-3 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-white px-3 text-[13px] font-semibold text-ink hover:border-brand hover:text-brand" data-testid={`entree-${x.k}-add`}>
                  {pick}
                  <Plus size={14} /> Ajouter
                </label>
              )}
            </div>
          )
        })}
        <div className={cn('rounded-2xl border p-4 sm:col-span-2', C.remise ? 'border-ok/30 bg-ok-bg/40' : 'border-[#e6eaf2] bg-white')} data-testid="entree-cles">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={!!C.remise} onChange={(e) => up((s) => void (s.cles.remise = e.target.checked))} className="h-4 w-4 accent-[#1f6bff]" data-testid="cle-remise" />
            <b className="text-[15px]">Remise des clés</b>
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-[140px_140px_1fr]">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Nombre de clés</span>
              <Input type="number" min={0} value={txt('nbCles')} onChange={(e) => up((s) => void (s.cles.nbCles = e.target.value))} aria-label="Nombre de clés" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Nombre de badges</span>
              <Input type="number" min={0} value={txt('nbBadges')} onChange={(e) => up((s) => void (s.cles.nbBadges = e.target.value))} aria-label="Nombre de badges" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-muted">Description (libre)</span>
              <Input value={txt('desc')} onChange={(e) => up((s) => void (s.cles.desc = e.target.value))} placeholder="Ex. 2 clés porte palière, 1 clé cave, badge parking" aria-label="Description des clés" />
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Petits composants ──────────────────────────────────────────────
function Chk({ on, onChange, label, desc, block, testid }: { on: boolean; onChange: (v: boolean) => void; label: string; desc?: string; block?: boolean; testid?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 transition', on ? 'border-brand/40 bg-frost/60' : 'border-[#e6eaf2] bg-white hover:border-line-strong')} data-testid={testid}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[#1f6bff]" />
      <span className="min-w-0 flex-1">
        <b className="block text-[14px]">{label}</b>
        {desc && <small className="text-[13px] text-muted">{desc}</small>}
      </span>
      {block && <Status tone="crit">Bloquant</Status>}
    </label>
  )
}
function RecapCard({ title, rows, onEdit, testid }: { title: string; rows: [string, ReactNode][]; onEdit: () => void; testid?: string }) {
  return (
    <div className="card p-4" data-testid={testid}>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[13px] font-bold tracking-wide text-muted uppercase">{title}</span>
        <button onClick={onEdit} className="text-[13px] font-semibold text-brand">
          Modifier
        </button>
      </div>
      {rows.map(([k, v], j) => (
        <div key={j} className="flex justify-between gap-4 border-t border-[#f1f3f8] py-2 text-[14px] first:border-0">
          <span className="text-muted">{k}</span>
          <span className="text-right font-semibold">{v}</span>
        </div>
      ))}
    </div>
  )
}

/** Résumé d'un parcours en cours (Carte, fiche du bien) : étape et libellé. */
/** Édition MVP : parcours en 5 étapes (écran repris du zip). */
const STEPS_MVP = ['Candidat locataire', 'Engagement de location', 'Rédaction du bail', 'Signature du bail', 'Avant l’entrée dans le bien']
export function parcoursLabel(s: ParcoursState) {
  if (MVP) return `Étape ${s.step} sur 5 · ${STEPS_MVP[s.step - 1] ?? ''}`
  return `Étape ${s.step} sur 4 · ${STEPS[s.step - 1]?.t ?? ''}${s.step === 2 && s.eng.sub === 1 ? ' (rédaction)' : ''}`
}
/** Mandat du bien expiré (mandat établi ou importé dans LocMate) : pas de nouveau parcours locatif. */
export const mandateExpired = (fin?: string) => !!fin && !isValid(fin)
export const useParcoursOf = (lotId?: string) => useParcours((s) => (lotId ? s.all[lotId] : undefined))
