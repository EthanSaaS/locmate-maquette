import { ed } from '../lib/edition'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Download, Equal, FileText, Minus, Send } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { PERIOD } from '../data/seed'
import { eur, fmtDayMonth, monthLabel } from '../lib/format'
import { useVatReturn } from '../lib/vatReturn'
import { useStore } from '../store/store'
import { Button, Status, cn } from '../ui/kit'
import { VatOverview, csvDownload } from '../ui/Vat'

/**
 * TVA, intégrée à la comptabilité : deux redevables, une même lecture.
 * Collectée − déductible = nette. Vérifier → valider → déclarer.
 * La validation passe l'écriture de liquidation et valide le contrôle TVA de la révision.
 */
/** Export CSV de la TVA de l'agence pour le comptable. */
export function exportAgencyVat(v: ReturnType<typeof useVatReturn>) {
  csvDownload(`tva-agence-${PERIOD}.csv`, [
    ['Période', monthLabel(PERIOD)],
    [],
    ['TVA collectée', 'Base HT', 'TVA'],
    ...v.agency.collectedSources.map((x) => [x.label, x.base.toFixed(2), x.vat.toFixed(2)]),
    [],
    ['TVA déductible', 'Fournisseur', 'N° facture', 'HT', 'TVA'],
    ...v.agency.deductibleInvoices.map((i) => [i.category, i.supplier, i.number, i.ht.toFixed(2), i.vat.toFixed(2)]),
    [],
    ['Collectée', v.agency.collected.toFixed(2)],
    ['Déductible', v.agency.deductible.toFixed(2)],
    ['Nette à payer', v.agency.net.toFixed(2)],
  ])
}

export function VatCenter() {
  return (
    <div className="space-y-5">
      <VatAgency />
      <VatOwners />
    </div>
  )
}

/** TVA de l'agence (sur ses honoraires uniquement) : vérifier → valider → déclarer. */
export function VatAgency() {
  const v = useVatReturn()
  const s = useStore()
  const [open, setOpen] = useState<'collectee' | 'deductible' | null>(null)
  const step = !v.current || v.changed ? (v.issues.length ? 0 : 1) : v.current.status === 'validee' ? 2 : 3
  const exportAgency = () => exportAgencyVat(v)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Steps step={step} />
        <span className="text-[13px] text-muted">La TVA de l’agence porte uniquement sur ses honoraires.</span>
      </div>

      {v.issues.length > 0 && (!v.current || v.changed) && (
        <div className="rounded-2xl bg-warn-bg/70 p-4">
          <div className="flex items-center gap-2 text-[14px] font-bold text-warn">
            <AlertTriangle size={15} /> Avant de valider · {v.issues.length} point{v.issues.length > 1 ? 's' : ''} à vérifier
          </div>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {v.issues.slice(0, 6).map((i, k) => (
              <div key={k} className="text-[13px] text-body">
                · {i.text}
                {'lotId' in i && i.lotId ? ` (${s.buildings.find((b) => b.id === s.lots.find((l) => l.id === i.lotId)?.buildingId)?.name} ${s.lots.find((l) => l.id === i.lotId)?.number})` : ''}
              </div>
            ))}
          </div>
          <div className="mt-2 text-[12px] text-muted">Ces points ne bloquent pas la TVA de l’agence ; ils concernent surtout le récapitulatif des propriétaires.</div>
        </div>
      )}

      {/* Agence */}
      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[17px] font-bold">TVA de l’agence · {monthLabel(PERIOD)}</div>
            <div className="text-[13px] text-muted">Sur vos honoraires · déclarée et payée par l’agence.</div>
          </div>
          {v.current && !v.changed ? (
            <Status tone="ok">{v.current.status === 'declaree' ? `Déclarée le ${fmtDayMonth(v.current.declaredAt!)}` : `Validée le ${fmtDayMonth(v.current.validatedAt)} par ${v.current.by}`}</Status>
          ) : v.changed ? (
            <Status tone="warn">Montant modifié depuis la validation</Status>
          ) : (
            <Status tone="neutral">À valider</Status>
          )}
        </div>

        <div className="mt-5 grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1.1fr]">
          <Block label="TVA collectée" sub="sur vos honoraires facturés" value={v.agency.collected} active={open === 'collectee'} onClick={() => setOpen(open === 'collectee' ? null : 'collectee')} />
          <Op icon={<Minus size={16} />} />
          <Block label="TVA déductible" sub="sur les frais payés par l’agence" value={v.agency.deductible} active={open === 'deductible'} onClick={() => setOpen(open === 'deductible' ? null : 'deductible')} />
          <Op icon={<Equal size={16} />} />
          <div className="rounded-2xl bg-navy p-5 text-white">
            <div className="text-[13px] text-white/60">{v.agency.net >= 0 ? 'TVA nette à payer' : 'Crédit de TVA'}</div>
            <div className="num mt-1 text-[28px] font-bold tracking-[-0.03em]">{eur(Math.abs(v.agency.net), true)}</div>
            <div className="text-[12px] text-white/50">pour {monthLabel(PERIOD)}</div>
          </div>
        </div>

        <AnimatePresence>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-4 rounded-2xl bg-mist p-4">
                {open === 'collectee' ? (
                  <>
                    {v.agency.collectedSources.map((x) => (
                      <Line key={x.label} k={x.label} sub={`base ${eur(x.base, true)} HT`} v={eur(x.vat, true)} />
                    ))}
                    <div className="mt-2 text-[12px] text-faint">Mêmes montants que les honoraires ci-dessus · honoraires de gestion selon le taux de chaque mandat.</div>
                  </>
                ) : (
                  <>
                    {v.agency.deductibleInvoices.length === 0 && <div className="text-[13px] text-muted">Aucune facture payée par l’agence ce mois-ci. Importez-les depuis Opérations et banque en choisissant « Agence ».</div>}
                    {v.agency.deductibleInvoices.map((i) => (
                      <Line key={i.id} k={`${i.supplier} · ${i.number}`} sub={`${i.category} · ${eur(i.ht, true)} HT`} v={i.vat ? eur(i.vat, true) : 'TVA non lue'} warn={!i.vat} />
                    ))}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(!v.current || v.changed) && (
            <Button variant="brand" onClick={() => (s.validateVat({ period: PERIOD, collected: v.agency.collected, deductible: v.agency.deductible, net: v.agency.net }), s.toast({ title: 'TVA de l’agence validée', description: 'Écriture de liquidation passée · contrôle TVA de la révision validé' }))}>
              {v.changed ? 'Valider le nouveau montant' : 'Valider le montant'}
            </Button>
          )}
          {v.current && !v.changed && v.current.status === 'validee' && (
            <Button variant="brand" onClick={() => (s.declareVat(PERIOD), s.toast({ title: 'Marquée comme déclarée', description: 'Déclaration et paiement effectués hors LocMate, auprès de l’administration' }))}>
              Marquer comme déclarée
            </Button>
          )}
          <Button onClick={exportAgency}>
            Export pour le comptable
          </Button>
          <span className="text-[12px] text-faint">LocMate prépare le montant ; la déclaration se fait auprès de l’administration fiscale.</span>
        </div>
      </section>

    </div>
  )
}

/** TVA des propriétaires (locaux taxables) : récapitulatifs préparés par LocMate, déclarés par chaque propriétaire. */
export function VatOwners() {
  const v = useVatReturn()
  const s = useStore()
  const [detail, setDetail] = useState(false)
  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-4">
          <div>
            <div className="text-[17px] font-bold">TVA des propriétaires</div>
            <div className="text-[13px] text-muted">Locaux taxables uniquement · chaque propriétaire déclare la sienne, LocMate lui prépare le récapitulatif</div>
          </div>
          <div className="text-right">
            <div className="text-[12px] text-muted">{v.byOwner.length} propriétaire{v.byOwner.length > 1 ? 's' : ''} concerné{v.byOwner.length > 1 ? 's' : ''}</div>
            <div className="num text-[17px] font-bold">{eur(v.ownersNet, true)} nets estimés</div>
          </div>
        </div>
        {v.byOwner.length === 0 && <div className="border-t border-line px-6 py-5 text-[14px] text-muted">Aucun local taxable : tous les loyers gérés sont exonérés.</div>}
        {v.byOwner.length > 0 && (
          <div className="hidden grid-cols-[1.6fr_1fr_1fr_1fr_auto] gap-3 border-y border-line bg-mist/60 px-6 py-2.5 text-[12px] font-semibold text-muted md:grid">
            <span>Propriétaire</span>
            <span className="text-right">Collectée (loyers)</span>
            <span className="text-right">Déductible (factures)</span>
            <span className="text-right">Nette estimée</span>
            <span className="w-24" />
          </div>
        )}
        {v.byOwner.map((x) => (
          <div key={x.owner.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line px-6 py-3.5 last:border-0 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{x.owner.name}</span>
              <span className={cn('block truncate text-[12px]', x.owner.vatNumber ? 'text-muted' : 'text-warn')}>
                {x.taxable.length} local{x.taxable.length > 1 ? 'aux' : ''} taxable{x.taxable.length > 1 ? 's' : ''} · {x.owner.vatNumber ? `n° ${x.owner.vatNumber}` : 'n° TVA à renseigner'}
              </span>
            </span>
            <span className="num hidden text-right text-[14px] md:block">{eur(x.collected, true)}</span>
            <span className="num hidden text-right text-[14px] md:block">{x.deductible ? `− ${eur(x.deductible, true)}` : '—'}</span>
            <span className="num text-right text-[15px] font-bold">{eur(x.net, true)}</span>
            <span className="flex w-28 justify-end gap-3 text-[13px] font-semibold">
              <button
                title="Exporter le récapitulatif"
                onClick={() =>
                  csvDownload(`tva-${x.owner.name.replace(/\s+/g, '-').toLowerCase()}-${PERIOD}.csv`, [
                    ['Propriétaire', x.owner.name, 'N° TVA', x.owner.vatNumber ?? 'non renseigné'],
                    [],
                    ['Bien', 'Base HT', 'TVA facturée', 'TVA exigible estimée'],
                    ...x.taxable.map((t) => [`${s.buildings.find((b) => b.id === t.lot.buildingId)?.name} ${t.lot.number}`, t.line.base, t.line.vat, t.line.vatDue]),
                    [],
                    ['Factures imputées', 'Fournisseur', 'N°', 'TVA'],
                    ...x.invoices.map((i) => ['', i.supplier, i.number, i.vat]),
                    [],
                    ['Collectée', x.collected],
                    ['Déductible', x.deductible],
                    ['Nette estimée', x.net],
                  ])
                }
                className="text-brand"
              >
                Récapitulatif
              </button>
              <button title={ed('Envoyer dans son espace', 'Envoyer par e-mail')} aria-label={ed('Envoyer dans son espace', 'Envoyer par e-mail')} onClick={() => (s.notify({ role: 'proprietaire', to: x.owner.id, title: 'Votre récapitulatif TVA est disponible', body: `${monthLabel(PERIOD)} · TVA nette estimée ${eur(x.net, true)}`, tab: 'documents' }), s.toast({ title: 'Récapitulatif envoyé', description: ed(`${x.owner.name} · dans son espace propriétaire`, `${x.owner.name} · par e-mail`) }))} className="text-muted hover:text-brand">
                <Send size={14} />
              </button>
            </span>
          </div>
        ))}
        <div className="border-t border-line px-6 py-3 text-[12px] text-faint">Exigibilité selon le paramétrage de chaque bien (encaissements ou débits). Montants estimés, à confirmer par le comptable du propriétaire.</div>
      </section>

      {v.history.length > 0 && (
        <section className="card p-6">
          <div className="text-[15px] font-bold">Historique</div>
          {v.history.map((h) => (
            <div key={h.period} className="mt-3 flex items-center justify-between text-[14px]">
              <span>
                <b>{monthLabel(h.period)}</b> · nette {eur(h.net, true)} (collectée {eur(h.collected, true)} − déductible {eur(h.deductible, true)})
              </span>
              <Status tone={h.status === 'declaree' ? 'ok' : 'brand'}>{h.status === 'declaree' ? 'Déclarée' : 'Validée'}</Status>
            </div>
          ))}
        </section>
      )}

      <button onClick={() => setDetail(!detail)} className="flex items-center gap-1.5 text-[13px] font-semibold text-brand">
        <FileText size={14} /> {detail ? 'Masquer' : 'Afficher'} le contrôle détaillé par bien (filtres, export complet)
        <ChevronDown size={14} className={cn('transition', detail && 'rotate-180')} />
      </button>
      {detail && <VatOverview />}
    </div>
  )
}

function Steps({ step }: { step: number }) {
  const items = ['Vérifier', 'Valider', 'Déclarer']
  return (
    <div className="flex items-center gap-2">
      {items.map((x, i) => (
        <div key={x} className="flex items-center gap-2">
          <span className={cn('flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold', i < step ? 'bg-[#e4f6ec] text-[#0f7a4a]' : i === step ? 'bg-navy text-white' : 'bg-[#eef1f6] text-[#3a4356]')}>
            {i + 1} · {x}
          </span>
          {i < items.length - 1 && <span className="h-px w-4 bg-line-strong" />}
        </div>
      ))}
    </div>
  )
}

function Block({ label, sub, value, active, onClick }: { label: string; sub: string; value: number; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={cn('rounded-2xl border p-5 text-left transition', active ? 'border-brand bg-frost/40' : 'border-line bg-white hover:border-line-strong')}>
      <div className="flex items-center justify-between text-[13px] text-muted">
        {label} <ChevronDown size={14} className={cn('transition', active && 'rotate-180')} />
      </div>
      <div className="num mt-1 text-[24px] font-bold tracking-[-0.02em]">{eur(value, true)}</div>
      <div className="text-[12px] text-faint">{sub}</div>
    </button>
  )
}
const Op = ({ icon }: { icon: ReactNode }) => <div className="flex items-center justify-center text-faint">{icon}</div>
function Line({ k, sub, v, warn }: { k: string; sub: string; v: string; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2 text-[13px] last:border-0">
      <span>
        <span className="block font-semibold">{k}</span>
        <span className="block text-[12px] text-muted">{sub}</span>
      </span>
      <span className={cn('num font-semibold', warn && 'text-warn')}>{v}</span>
    </div>
  )
}
