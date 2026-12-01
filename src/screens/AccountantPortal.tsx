import { ArrowLeft, Check, Download, FileSpreadsheet, FileText, Landmark, Lock, MessageCircle, Package, Scale, Send, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { FORMAT_LABEL } from '../data/accounting'
import { PERIOD } from '../data/seed'
import { SOFTWARE, balanceFile, download, entriesFile, invoicesIndex, ledgerByLotFile, ledgerFile, statementFile, type Software } from '../lib/exports'
import { lotName, useLotAccounts } from '../lib/lotAccounts'
import { balanceLotsHtml, cacDossierHtml, grandLivreLotsHtml, reconciliationHtml } from '../lib/financeDocs'
import { HtmlPrintPreview } from '../ui/LeasePrint'
import { eur, fmtDate, fmtDayMonth, monthLabel } from '../lib/format'
import { BOOKS, CHART, JOURNALS, useLedger } from '../lib/ledger'
import { useStore } from '../store/store'
import { planHas } from '../lib/access'
import { useBalances } from './Compta'
import { Symbol, Wordmark, cn } from '../ui/kit'

/**
 * Espace du cabinet comptable : tout récupérer en un clic, au format de son logiciel.
 * Lecture et export uniquement, par lien sécurisé ; questions à l'agence tracées.
 */
export default function AccountantPortal({ token }: { token: string }) {
  const s = useStore()
  const nav = useNavigate()
  const acc = s.accountants.find((a) => a.token === token)
  const ledger = useLedger()
  const bal = useBalances()
  const [sw, setSw] = useState<Software>((acc?.software as Software) ?? 'fec')
  const [doc, setDoc] = useState<null | 'gl' | 'bal' | 'cac' | 'rap'>(null)
  const lots = useLotAccounts()
  const [q, setQ] = useState('')
  const enabled = planHas(s.agency.plan, 'accountant_portal')
  useEffect(() => {
    if (enabled && acc?.status === 'actif') s.accountantSeen(token)
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  const place = (id?: string) => {
    const l = s.lots.find((x) => x.id === id)
    return l ? `${s.buildings.find((b) => b.id === l.buildingId)?.name} ${l.number}` : ''
  }
  const byBook = useMemo(() => (Object.keys(BOOKS) as (keyof typeof BOOKS)[]).map((b) => ({ b, n: ledger.entries.filter((e) => e.book === b).length })).filter((x) => x.n), [ledger.entries])
  const back = s.loggedIn && (
    <button onClick={() => nav('/argent?vue=compta&espace=comptes&sous=exports')} className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-[13px] font-semibold text-white shadow-xl">
      <ArrowLeft size={13} /> Démo : revenir dans LocMate (vue agence)
    </button>
  )
  if (!enabled || !acc || acc.status !== 'actif')
    return (
      <Wrap back={back} agency={s.agency.name}>
        <div className="mx-auto mt-16 max-w-md rounded-[28px] bg-white p-6 text-center shadow-[var(--shadow-card)]">
          <Lock size={26} className="mx-auto text-faint" />
          <div className="mt-3 text-[17px] font-bold">Accès désactivé</div>
          <p className="mt-1 text-[14px] text-muted">Demandez un nouveau lien à l’agence.</p>
        </div>
      </Wrap>
    )
  const period = monthLabel(PERIOD)
  const closed = s.closedPeriods.includes(PERIOD)
  const slug = PERIOD
  const vat = s.vatReturns.find((v) => v.period === PERIOD)
  const missing = s.invoices.filter((i) => !i.file)
  const dl = (name: string, content: string, label: string) => (download(name, content), s.accountantSeen(token, label))
  const pack = () => {
    if (sw === 'dext') dl(`locmate-pieces-${slug}.csv`, invoicesIndex(s.invoices, place), `Index des pièces ${period} (Dext)`)
    else dl(`locmate-ecritures-${slug}-${sw}.${SOFTWARE[sw].ext}`, entriesFile(sw, ledger.entries, JOURNALS), `Écritures ${period} (${SOFTWARE[sw].label})`)
    download(`locmate-balance-${slug}.csv`, balanceFile(ledger.entries))
    download(`locmate-grand-livre-${slug}.csv`, ledgerFile(ledger.entries))
    download(`locmate-pieces-${slug}.csv`, invoicesIndex(s.invoices, place))
    s.bankStatements.forEach((st) => download(`releve-${st.periodStart}-${st.periodEnd}.csv`, statementFile(st, s.bankLines)))
    s.accountantSeen(token, `Pack complet ${period} (${SOFTWARE[sw].label})`)
    s.toast({ title: 'Pack téléchargé', description: 'Écritures, balance, grand livre, relevés et index des pièces' })
  }
  const myQs = s.accountantQuestions
  return (
    <Wrap back={back} agency={s.agency.name}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-muted">
            {acc.cabinet} · {acc.name}
          </div>
          <h1 className="mt-1 text-[32px] leading-tight font-bold tracking-[-0.03em]">Comptabilité de {s.agency.name}</h1>
          <p className="mt-1 text-[14px] text-muted">Comptabilité mandant tenue par LocMate à partir des loyers, relevés bancaires et factures. Tout est exportable au format de votre logiciel.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip ok={closed} label={closed ? `Rapprochement ${period} validé` : `Rapprochement ${period} en cours`} />
          <Chip ok={!bal.pending && Math.abs(bal.gap) < 0.01} label={bal.pending ? `Justification ${bal.waiting}` : Math.abs(bal.gap) < 0.01 ? 'Compte mandant justifié' : `Écart ${eur(bal.gap, true)}`} />
          <Chip ok={ledger.balanced} label={ledger.balanced ? 'Écritures équilibrées' : 'Déséquilibre'} />
        </div>
      </div>

      {/* Tout récupérer */}
      <div className="mt-6 rounded-[28px] bg-navy p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[13px] text-white/60">
              <Package size={14} /> Tout récupérer · {period}
            </div>
            <div className="mt-1 text-[20px] font-bold">Écritures, balance, grand livre, relevés bancaires et pièces</div>
          </div>
          <button onClick={pack} className="flex h-12 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-navy hover:bg-frost">
            <Download size={16} /> Télécharger le pack
          </button>
        </div>
        <div className="mt-5 text-[13px] text-white/60">Format de votre logiciel</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(SOFTWARE) as Software[]).map((k) => (
            <button key={k} onClick={() => setSw(k)} className={cn('h-10 rounded-full px-4 text-[13px] font-semibold transition', sw === k ? 'bg-white text-navy' : 'bg-white/10 text-white hover:bg-white/15')}>
              {SOFTWARE[k].label}
            </button>
          ))}
        </div>
        <div className="mt-2 text-[12px] text-white/55">{SOFTWARE[sw].detail} · gabarit d’import à valider avec l’éditeur.</div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card icon={<FileSpreadsheet size={16} />} title="Écritures" right={`${ledger.entries.length} écritures`}>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-mist px-2.5 py-1 text-[12px]">
              Journaux <b className="font-mono">BQ</b> {JOURNALS.BQ} · <b className="font-mono">OD</b> {JOURNALS.OD} · <b className="font-mono">VT</b> {JOURNALS.VT}
            </span>
            {byBook.map((x) => (
              <span key={x.b} className="rounded-full bg-mist px-2.5 py-1 text-[12px]">
                {BOOKS[x.b]} · {x.n}
              </span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(Object.keys(SOFTWARE) as Software[])
              .filter((k) => k !== 'dext')
              .map((k) => (
                <button key={k} onClick={() => dl(`locmate-ecritures-${slug}-${k}.${SOFTWARE[k].ext}`, entriesFile(k as Exclude<Software, 'dext'>, ledger.entries, JOURNALS), `Écritures ${period} (${SOFTWARE[k].label})`)} className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-left text-[13px] font-semibold hover:border-brand">
                  {SOFTWARE[k].label}
                  <Download size={14} className="text-brand" />
                </button>
              ))}
          </div>
          <div className="mt-3 text-[12px] text-faint">Débit total {eur(ledger.debit, true)} = crédit total {eur(ledger.credit, true)} · chaque écriture porte l’identifiant de l’opération d’origine.</div>
        </Card>

        <Card icon={<Landmark size={16} />} title="Relevés bancaires" right={`${s.bankStatements.length} relevés`}>
          {[...s.bankStatements].reverse().map((st) => (
            <div key={st.id} className="flex items-center gap-3 border-b border-line py-2.5 text-[13px] last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{st.file}</span>
                <span className="block text-[12px] text-muted">
                  {fmtDayMonth(st.periodStart)} → {fmtDayMonth(st.periodEnd)} · {FORMAT_LABEL[st.format]} · solde final {eur(st.closing, true)}
                </span>
              </span>
              <button onClick={() => dl(`releve-${st.periodStart}-${st.periodEnd}.csv`, statementFile(st, s.bankLines), `Relevé ${st.file}`)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-mist">
                <Download size={14} className="text-brand" />
              </button>
            </div>
          ))}
          <div className="mt-2 text-[12px] text-faint">Chaque ligne avec son affectation (loyer, facture, reversement…) et son statut de rapprochement.</div>
        </Card>

        <Card icon={<FileText size={16} />} title="Pièces justificatives" right={`${s.invoices.length} factures${missing.length ? ` · ${missing.length} manquante${missing.length > 1 ? 's' : ''}` : ''}`}>
          {s.invoices.slice(0, 6).map((i) => (
            <div key={i.id} className="flex items-center gap-3 border-b border-line py-2 text-[13px] last:border-0">
              <FileText size={14} className={i.file ? 'text-brand' : 'text-crit'} />
              <span className="min-w-0 flex-1 truncate">
                {i.supplier} · {i.number}
              </span>
              <span className="num font-semibold">{eur(i.ttc, true)}</span>
            </div>
          ))}
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => dl(`locmate-pieces-${slug}.csv`, invoicesIndex(s.invoices, place), `Index des pièces ${period}`)} className="flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-semibold hover:border-brand">
              <Download size={13} /> Index des pièces (CSV)
            </button>
            <button onClick={() => (s.accountantSeen(token, `Envoi des pièces vers Dext · ${period}`), s.toast({ title: 'Pièces envoyées vers Dext', description: `${s.invoices.length - missing.length} PDF · envoi simulé` }))} className="flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-semibold hover:border-brand">
              <Send size={13} /> Envoyer les PDF vers Dext
            </button>
          </div>
        </Card>

        <Card icon={<Scale size={16} />} title="Les quatre documents du cabinet">
          <Row k="1 · Balance des lots (PDF)" onClick={() => (setDoc('bal'), s.accountantSeen(token, `Balance des lots ${period} (PDF)`))} />
          <Row k="2 · Grand livre détaillé par lot (PDF)" onClick={() => (setDoc('gl'), s.accountantSeen(token, `Grand livre par lot ${period} (PDF)`))} />
          <Row k="3 · État de rapprochement bancaire (PDF)" onClick={() => (setDoc('rap'), s.accountantSeen(token, `État de rapprochement ${period} (PDF)`))} />
          <Row k="4 · Relevé du compte bancaire de gestion (CSV)" onClick={() => { const st = [...s.bankStatements].filter((x) => x.accountId === 'ba-mandant').sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))[0]; if (st) dl(`releve-gestion-${st.periodStart}-${st.periodEnd}.csv`, statementFile(st, s.bankLines), `Relevé du compte de gestion ${st.file}`) }} />
          <div className="mt-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Compléments</div>
          <Row k="Grand livre détaillé par lot (CSV)" onClick={() => dl(`locmate-grand-livre-par-lot-${slug}.csv`, ledgerByLotFile(ledger.entries, (id) => { const a = lots.byLot(id); return a ? lotName(a) : '' }, (id) => s.owners.find((o) => o.id === id)?.name ?? ''), `Grand livre par lot ${period}`)} />
          <Row k="Dossier de contrôle CAC (PDF)" onClick={() => (setDoc('cac'), s.accountantSeen(token, `Dossier CAC ${period} (PDF)`))} />
          <Row k="Balance générale (CSV)" onClick={() => dl(`locmate-balance-${slug}.csv`, balanceFile(ledger.entries), `Balance ${period}`)} />
          <Row k="Grand livre par compte (CSV)" onClick={() => dl(`locmate-grand-livre-${slug}.csv`, ledgerFile(ledger.entries), `Grand livre ${period}`)} />
          <HtmlPrintPreview
            html={doc === 'gl' ? grandLivreLotsHtml(lots.all, s.agency) : doc === 'bal' ? balanceLotsHtml(lots.all, s.agency) : doc === 'rap' ? reconciliationHtml(bal, s.bankLines, s.agency) : doc === 'cac' ? cacDossierHtml({ accounts: lots.all, j: bal, lines: s.bankLines, invoices: s.invoices, calls: s.fundCalls, entries: ledger.entries, balanced: ledger.balanced, checks: [{ label: 'Écritures équilibrées', ok: ledger.balanced }, { label: 'Compte mandant justifié (écart nul)', ok: Math.abs(bal.gap) < 0.01 }, { label: 'Mouvements bancaires affectés', ok: !s.bankLines.some((l) => l.status !== 'identifie') }, { label: 'Pièces justificatives jointes', ok: !s.invoices.some((i) => !i.file) }] }, s.agency) : ''}
            name={`locmate-${doc}-${slug}.html`}
            title={doc === 'gl' ? 'Grand livre par lot' : doc === 'bal' ? 'Balance des comptes de lots' : doc === 'rap' ? 'État de rapprochement bancaire' : 'Dossier de contrôle (CAC)'}
            sub={`${period} · comptabilité tenue par lot`}
            open={!!doc}
            onClose={() => setDoc(null)}
          />
          <div className="mt-2 space-y-1 rounded-xl bg-mist p-3 text-[13px]">
            <div className="flex justify-between">
              <span className="text-muted">Fonds détenus pour compte de tiers</span>
              <span className="num font-semibold">{eur(bal.expected, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Solde du dernier relevé</span>
              <span className="num font-semibold">{eur(bal.bank, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">TVA de l’agence ({period})</span>
              <span className="num font-semibold">{vat ? `${eur(vat.net, true)} · ${vat.status === 'declaree' ? 'déclarée' : 'validée'}` : 'non validée'}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5">
        <Card icon={<FileText size={16} />} title="Plan des comptes" right="Système validé oralement par le cabinet · version à confirmer par écrit">
          <div className="grid gap-x-8 md:grid-cols-2">
            {(Object.keys(BOOKS) as (keyof typeof BOOKS)[]).map((b) => (
              <div key={b}>
                <div className="mb-1 text-[12px] font-semibold tracking-wide text-muted uppercase">{BOOKS[b]}</div>
                {CHART.filter((c) => c.book === b).map((c) => (
                  <div key={c.account} className="flex gap-3 border-b border-line py-1.5 text-[13px] last:border-0">
                    <span className="num w-28 shrink-0 font-mono font-semibold">{c.account}</span>
                    <span className="text-body">{c.label}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 text-[12px] text-faint">Gestion : journaux BQ et OD · agence : AC, VT, BQ, OD, CA · libellé explicite sur chaque écriture · TVA uniquement côté agence, sur les honoraires · pas de 411, 419, 401 ni 471 en gestion.</div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card icon={<MessageCircle size={16} />} title="Questions à l’agence">
          <div className="flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex. il manque la facture du 12 octobre, pouvez-vous la joindre ?" className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong px-3 text-[14px] outline-none focus:border-brand" />
            <button disabled={q.trim().length < 5} onClick={() => (s.askAgency({ text: q.trim(), by: acc.name }), setQ(''), s.toast({ title: 'Question envoyée', description: 'L’agence la voit dans ses contrôles' }))} className="btn-brand flex h-11 items-center gap-1.5 rounded-xl px-4 text-[14px] font-semibold text-white disabled:opacity-40">
              <Send size={14} /> Envoyer
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {myQs.map((x) => (
              <div key={x.id} className="rounded-xl border border-line p-3 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-faint">
                    {x.by} · {fmtDayMonth(x.date)}
                  </span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', x.status === 'repondue' ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{x.status === 'repondue' ? 'Répondue' : 'En attente'}</span>
                </div>
                <div className="mt-1">{x.text}</div>
                {x.answer && <div className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-body">↳ {x.answer} <span className="text-faint">· {x.answeredBy}</span></div>}
              </div>
            ))}
          </div>
        </Card>
        <Card icon={<ShieldCheck size={16} />} title="Votre accès">
          <div className="space-y-1 text-[13px]">
            <div>
              Ouvert le {fmtDate(acc.createdAt)} par {acc.createdBy}
            </div>
            <div className="text-muted">Lecture et export uniquement · aucune modification possible</div>
          </div>
          <div className="mt-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Téléchargements</div>
          {acc.downloads.slice(0, 6).map((d, i) => (
            <div key={i} className="mt-1.5 flex items-center gap-2 text-[13px]">
              <Check size={12} className="text-ok" /> {d.label} <span className="text-faint">· {fmtDayMonth(d.date)}</span>
            </div>
          ))}
        </Card>
      </div>
      <div className="h-16" />
    </Wrap>
  )
}

function Wrap({ children, back, agency }: { children: ReactNode; back?: ReactNode; agency: string }) {
  return (
    <div className="min-h-full bg-[#eef2f8]">
      <div className="mx-auto max-w-[1120px] px-4 py-5 md:px-8">
        <div className="mb-5 flex items-center justify-between">
          <span className="text-[14px] font-bold">Espace expert-comptable · {agency}</span>
          <span className="flex items-center gap-1.5 text-[12px] text-muted">
            via <Symbol size={18} glow={false} beside /> <Wordmark className="text-[13px]" />
          </span>
        </div>
        {children}
      </div>
      {back}
    </div>
  )
}
function Card({ icon, title, right, children }: { icon: ReactNode; title: string; right?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-2 text-[15px] font-bold">
          <span className="text-brand">{icon}</span> {title}
        </span>
        {right && <span className="text-[12px] text-muted">{right}</span>}
      </div>
      {children}
    </div>
  )
}
const Chip = ({ ok, label }: { ok: boolean; label: string }) => <span className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold', ok ? 'bg-ok-bg text-ok' : 'bg-warn-bg text-warn')}>{ok ? <Check size={12} strokeWidth={3} /> : '!'} {label}</span>
const Row = ({ k, onClick }: { k: string; onClick: () => void }) => (
  <button onClick={onClick} className="flex w-full items-center justify-between border-b border-line py-2.5 text-left text-[14px] font-semibold hover:text-brand">
    {k} <Download size={14} className="text-brand" />
  </button>
)
