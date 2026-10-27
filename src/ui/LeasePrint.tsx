import { AnimatePresence, motion } from 'motion/react'
import { Download, Printer, X } from 'lucide-react'
import { useMemo, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AGENCY, TODAY, addDays, addMonths } from '../data/seed'
import { RULES, TEXTS, type TextId } from '../data/legal'
import { regimeMeta } from '../lib/status'
import { eur, fmtDate } from '../lib/format'
import { euroWords } from '../lib/words'
import { isTaxable, vatInvoiced, vatOf } from '../lib/vat'
import { useStore } from '../store/store'
import { Button, useEsc } from './kit'
import type { LeaseDocData } from './LeaseDoc'

/**
 * Contrat imprimable (A4) généré en HTML autonome : même document pour
 * l'aperçu, l'impression et le téléchargement. Les passages propres au régime
 * reprennent le référentiel juridique, avec leur source, et restent « à valider ».
 */

export const MARK = `<svg viewBox="0 0 64 64" width="34" height="34" fill="none"><defs><linearGradient id="pa" gradientUnits="userSpaceOnUse" x1="4" y1="18.5" x2="28" y2="50.5"><stop offset="0" stop-color="#2f8dff"/><stop offset="0.24" stop-color="#1b6dff"/><stop offset="0.26" stop-color="#0f4ade"/><stop offset="1" stop-color="#05229a"/></linearGradient><linearGradient id="pb" gradientUnits="userSpaceOnUse" x1="36" y1="10" x2="56" y2="52"><stop offset="0" stop-color="#6fcbff"/><stop offset="0.5" stop-color="#3aa6ff"/><stop offset="1" stop-color="#1c86ff"/></linearGradient><linearGradient id="pc" gradientUnits="userSpaceOnUse" x1="18" y1="45" x2="49" y2="57"><stop offset="0" stop-color="#1b63f5"/><stop offset="0.55" stop-color="#3a9dff"/><stop offset="1" stop-color="#5ec2ff"/></linearGradient></defs><path d="M33 50.5 L14 50.5 Q9.5 50.5 9.5 46 L9.5 26.2 Q9.5 24 11.3 22.8 L30 10.6 Q32 9.3 34 10.6 L38 13.2" stroke="url(#pa)" stroke-width="11" stroke-linejoin="round"/><path d="M36.5 12.2 L52.7 22.8 Q54.5 24 54.5 26.2 L54.5 48.5" stroke="url(#pb)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 44.6 Q16.8 44 17.6 44 L37.6 44 Q39.6 44 41.3 45.1 L47.6 50.9 A5 5 0 0 1 43 59.7 L34.6 57 Q33.4 56.6 32.4 55.9 L17.8 46.2 Q16.3 45.5 16.5 44.6 Z" fill="url(#pc)"/><circle cx="32" cy="34" r="7" fill="#1f7bff"/></svg>`

const agencyBrand = () => useStore.getState().agency
/** Logo de l'agence en haut à gauche des PDF ; à défaut de logo importé, ses initiales. */
export function agencyLogoHtml() {
  const a = agencyBrand()
  const initials = a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase()
  return a.logo ? `<img class="alogo" src="${a.logo}" alt="${esc(a.name)}">` : `<span class="amono">${esc(initials)}</span>`
}
/** Baux : logo de l'agence seul, centré au-dessus du titre ; avec celui de la Chambre, les deux alignés au centre. */
export function leaseLogosHtml() {
  const a = agencyBrand()
  const imgs = [a.logo && `<img src="${a.logo}" alt="${esc(a.name)}">`, a.chamberLogo && `<img src="${a.chamberLogo}" alt="Chambre Immobilière Monégasque">`].filter(Boolean)
  return imgs.length ? `<div class="lease-logos">${imgs.join('')}</div>` : ''
}
/** Mention LocMate en bas au centre de chaque document. */
export const madeByHtml = () => `<div class="made">${MARK.replace('width="34" height="34"', 'width="22" height="22"')}<span>Généré par <b>LocMate</b></span></div>`

export const CSS = `
@page { size: A4; margin: 20mm 18mm 22mm;
  @bottom-left { content: "Paraphes : ________   ________"; font: 8pt 'Plus Jakarta Sans', Arial, sans-serif; color: #7a8599; }
  @bottom-right { content: "Page " counter(page) " / " counter(pages); font: 8pt 'Plus Jakarta Sans', Arial, sans-serif; color: #7a8599; } }
* { box-sizing: border-box; }
html, body { margin: 0; background: #e9edf3; }
body { font-family: 'Plus Jakarta Sans', 'Helvetica Neue', Arial, sans-serif; color: #1c2433; font-size: 10pt; line-height: 1.6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { width: 210mm; min-height: 297mm; margin: 24px auto; background: #fff; padding: 20mm 18mm 22mm; box-shadow: 0 12px 40px -12px rgba(16,40,90,.25); }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 14px; border-bottom: 1.5px solid #1f6bff; }
.agency { display: flex; gap: 10px; align-items: center; font-size: 8.5pt; color: #5b6578; line-height: 1.4; }
.agency b { color: #0b1530; font-size: 9.5pt; }
.ref { text-align: right; font-size: 8.5pt; color: #5b6578; line-height: 1.5; }
.ref b { color: #0b1530; }
.warn { margin: 14px 0 0; padding: 7px 12px; border: 1px dashed #e0a100; background: #fff8e6; color: #7a5600; font-size: 8.5pt; border-radius: 6px; }
.title { text-align: center; margin: 26px 0 6px; }
.title .k { font-size: 8.5pt; letter-spacing: .18em; text-transform: uppercase; color: #5b6578; font-weight: 600; }
.title h1 { margin: 6px 0 4px; font-size: 19pt; letter-spacing: -.01em; color: #0b1530; }
.title .r { display: inline-block; margin-top: 4px; padding: 3px 12px; border-radius: 99px; background: #eaf1ff; color: #1446d8; font-weight: 600; font-size: 9pt; }
h2 { font-size: 9.5pt; text-transform: uppercase; letter-spacing: .1em; color: #1446d8; margin: 18px 0 6px; break-after: avoid; }
p { margin: 0 0 6px; text-align: justify; }
.parties { margin-top: 18px; }
.party { padding: 10px 14px; border: 1px solid #dfe5ee; border-radius: 8px; margin-bottom: 8px; break-inside: avoid; }
.party .l { font-size: 8pt; text-transform: uppercase; letter-spacing: .12em; color: #7a8599; font-weight: 600; margin-bottom: 2px; }
.v { font-weight: 600; color: #0b1530; }
.blank { display: inline-block; min-width: 90px; border-bottom: 1px dotted #9aa4b5; }
.src { display: block; margin-top: 2px; font-size: 7.5pt; color: #7a8599; }
.src i { font-style: normal; color: #b07a00; }
table.money { width: 100%; border-collapse: collapse; margin: 6px 0 8px; font-size: 9.5pt; }
table.money td { padding: 5px 10px; border-bottom: 1px solid #edf0f5; }
table.money td:last-child { text-align: right; font-weight: 600; color: #0b1530; white-space: nowrap; }
table.money tr.t td { border-top: 1.5px solid #1c2433; border-bottom: 0; font-weight: 700; }
ul { margin: 0 0 6px; padding-left: 18px; } li { margin-bottom: 2px; }
.sign { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 16px; break-inside: avoid; }
.sign div { border: 1px solid #dfe5ee; border-radius: 8px; padding: 10px 12px; height: 120px; font-size: 8.5pt; color: #5b6578; }
.sign b { display: block; color: #0b1530; font-size: 9pt; }
.alogo { display: block; height: 14mm; max-width: 55mm; object-fit: contain; object-position: left center; }
.amono { display: flex; align-items: center; justify-content: center; width: 14mm; height: 14mm; border-radius: 3mm; background: #14264f; color: #fff; font-weight: 700; font-size: 11pt; letter-spacing: .04em; }
.lease-logos { display: flex; justify-content: center; align-items: center; gap: 12mm; margin: 22px 0 -8px; }
.lease-logos img { height: 18mm; max-width: 62mm; object-fit: contain; }
.made { margin-top: 22px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 10pt; color: #5b6578; letter-spacing: .01em; }
.made svg { width: 22px; height: 22px; }
.made b { color: #0b1530; font-weight: 700; }
.foot { margin-top: 22px; padding-top: 8px; border-top: 1px solid #edf0f5; font-size: 7.5pt; color: #7a8599; text-align: center; }
.keep { break-inside: avoid; }
.bar { position: sticky; top: 0; display: flex; justify-content: center; gap: 8px; padding: 10px; background: rgba(233,237,243,.9); backdrop-filter: blur(6px); }
.bar button { font: 600 13px 'Plus Jakarta Sans', Arial, sans-serif; border: 0; border-radius: 99px; padding: 9px 18px; background: #1f6bff; color: #fff; cursor: pointer; }
@media (max-width: 640px) { .sheet { width: auto; min-height: 0; margin: 0; padding: 18px 16px 28px; box-shadow: none; } .head { flex-direction: column; } .sign { grid-template-columns: 1fr; } table.money td:last-child { white-space: normal; } table.money td { padding: 5px 4px; } }
@media print { html, body { background: #fff; } .sheet { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; } .bar { display: none; } }
`

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const long = (iso: string) => fmtDate(iso, 'long').replace(/^1 /, '1er ')
const v = (s: unknown) => (s === undefined || s === null || s === '' ? '<span class="blank">&nbsp;</span>' : `<span class="v">${esc(s)}</span>`)

function rule(id: string) {
  const r = RULES.find((x) => x.id === id)
  if (!r) return ''
  const src = r.sources.map((s) => `${TEXTS[s.text as TextId].title.split(' du ')[0]}, ${s.article}`).join(' ; ')
  return `<p>${esc(r.summary)}<span class="src">Source : ${esc(src)} · <i>référentiel à valider juridiquement</i></span></p>`
}

export function leaseHtml(d: LeaseDocData, opts: { basis?: string } = {}) {
  const r = d.regime ?? 'libre'
  const end = d.start && d.months ? addDays(addMonths(d.start, d.months), -1) : undefined
  const o = d.owner
  const t = d.tenant
  const tenantName = t.lastName ? `${t.civility ?? ''} ${t.firstName ?? ''} ${t.lastName.toUpperCase()}`.trim() : undefined
  const vatCfg = d.lot ? vatOf(d.lot) : null
  const taxable = !!vatCfg && isTaxable(vatCfg)
  const vat = taxable && vatCfg ? vatInvoiced(d.rent ?? 0, d.charges ?? 0, vatCfg) : 0
  const total = (d.rent ?? 0) + (d.charges ?? 0) + vat
  const day = d.paymentDay ? (d.paymentDay === 1 ? '1er' : String(d.paymentDay)) : undefined
  const texts: TextId[] = r === 'protege' ? ['l1235', 'am609'] : r === 'loi887' ? ['l887'] : []
  let n = 0
  const art = (title: string, body: string) => `<section><h2>Article ${++n} · ${esc(title)}</h2>${body}</section>`

  const body = `
<div class="head">
  <div class="agency"><div><b>${esc(AGENCY.legal)}</b><br>${esc(AGENCY.address)}<br>${esc(AGENCY.carte)}</div></div>
  <div class="ref">Contrat <b>${esc(d.ref ?? 'Brouillon')}</b><br>Édité le ${esc(long(TODAY))}<br>via LocMate</div>
</div>
<div class="warn">Modèle de démonstration généré par une maquette : fictif et sans valeur juridique. Le modèle de contrat doit être validé par un professionnel du droit monégasque avant toute utilisation réelle.</div>

${leaseLogosHtml()}<div class="title">
  <div class="k">Principauté de Monaco</div>
  <h1>Contrat de location</h1>
  <div>Local à usage d’habitation</div>
  <div class="r">${esc(regimeMeta[r].label)}</div>
</div>

<div class="parties">
  <div class="party"><div class="l">Le bailleur</div>${
    o
      ? `${v(o.name)}${o.kind === 'societe' ? `, représentée par ${v(o.representative)}, ayant son siège` : `, de nationalité ${v(o.nationality?.toLowerCase())}, demeurant`} ${v(o.address)}.<br>Représenté par son mandataire ${v(AGENCY.legal)}, ${esc(AGENCY.address)}, titulaire de la ${esc(AGENCY.carte.replace(/^Carte/, 'carte'))}.`
      : v('')
  }</div>
  <div class="party"><div class="l">Le locataire</div>${v(tenantName)}, né(e) le ${v(t.birthDate ? long(t.birthDate) : '')} à ${v(t.birthPlace)}, de nationalité ${v(t.nationality?.toLowerCase())}, titulaire de la pièce d’identité n° ${v(t.docNumber)}.</div>
</div>
<p>Il a été convenu et arrêté ce qui suit.</p>

${art(
  'Objet et désignation',
  `<p>Le bailleur donne en location au locataire, qui accepte, un appartement de type ${v(d.lot?.type.toLowerCase())} d’une surface d’environ ${v(d.lot ? `${d.lot.surface} m²` : '')}, situé au ${v(d.lot ? `${d.lot.floor}e étage` : '')} de l’immeuble ${v(d.building?.name)}, ${v(d.building ? `${d.building.address}, 98000 Monaco` : '')}, lot n° ${v(d.lot?.number)}${d.lot && d.lot.annexes.length ? `, avec ${v(d.lot.annexes.join(' et ').toLowerCase())}` : ''}.</p><p>Le locataire déclare bien connaître les lieux pour les avoir visités. Ils sont loués à usage exclusif d’habitation.</p>`,
)}

${art(
  'Régime applicable',
  `<p>Les parties déclarent que le présent bail relève du régime suivant : ${v(regimeMeta[r].label)}.${
    texts.length ? ` Il est soumis aux dispositions de : ${texts.map((k) => esc(TEXTS[k].title)).join(' ; ')}.` : ' Il est régi par les stipulations du présent contrat et par le droit commun du louage.'
  }</p>${opts.basis ? `<p>Qualification retenue par le gestionnaire : ${esc(opts.basis)}</p>` : ''}${
    texts.length ? `<span class="src">Versions consultées sur Legimonaco le ${esc(fmtDate('2026-10-15', 'long'))} · <i>qualification à valider juridiquement</i></span>` : ''
  }`,
)}

${art(
  'Durée',
  `<p>Le bail est consenti pour une durée de ${v(d.months ? `${d.months} mois` : '')}, à compter du ${v(d.start ? long(d.start) : '')} pour se terminer le ${v(end ? long(end) : '')}.</p>${r === 'protege' ? rule('r-duree') : r === 'loi887' ? rule('r887-duree') : ''}`,
)}

${art(
  'Loyer et charges',
  `<table class="money"><tr><td>Loyer mensuel principal${taxable ? ' hors taxes' : ''}</td><td>${d.rent ? esc(eur(d.rent)) : '—'}</td></tr><tr><td>Provision mensuelle sur charges${taxable ? ' hors taxes' : ''}</td><td>${d.charges ? esc(eur(d.charges)) : '—'}</td></tr>${taxable && vatCfg ? `<tr><td>TVA ${vatCfg.rate} %${vatCfg.charges === 'hors_tva' ? ' (sur le loyer)' : ''}</td><td>${esc(eur(vat))}</td></tr>` : ''}<tr class="t"><td>Total mensuel${taxable ? ' TTC' : ''}</td><td>${total ? esc(eur(total)) : '—'}</td></tr></table>${taxable && vatCfg?.optionSince ? `<p>Le bailleur a opté pour l’assujettissement du loyer à la TVA à compter du ${v(long(vatCfg.optionSince))}.</p>` : ''}
  <p>Soit un loyer principal de ${v(d.rent ? euroWords(d.rent) : '')}, payable d’avance le ${v(day)} de chaque mois par virement sur le compte du mandataire. Les provisions sur charges font l’objet d’une régularisation annuelle sur justificatifs.</p>${
    r === 'protege' ? rule('r-hausse') : r === 'loi887' ? rule('r887-indexation') : '<p>Révision du loyer : selon la clause d’indexation convenue entre les parties <span class="blank">&nbsp;</span>.</p>'
  }`,
)}

${art(
  'Dépôt de garantie',
  `<p>Le locataire verse à la signature un dépôt de garantie de ${v(d.deposit ? eur(d.deposit) : '')}${d.deposit ? ` (${esc(euroWords(d.deposit))})` : ''}. Il ne porte pas intérêt, est conservé par le mandataire sur un compte distinct et ne peut être imputé par le locataire sur le dernier loyer.</p>${
    r === 'protege' ? rule('r-depot') : '<p>Il est restitué après la remise des clés, déduction faite des sommes dûment justifiées restant dues au bailleur.</p>'
  }`,
)}

${art('État des lieux', '<p>Un état des lieux est établi contradictoirement entre les parties lors de la remise des clés et lors de leur restitution. Il est annexé au présent contrat.</p>')}

${art(
  'Obligations du locataire',
  '<ul><li>payer le loyer et les charges aux termes convenus ;</li><li>user paisiblement des lieux suivant leur destination et respecter le règlement de l’immeuble ;</li><li>assurer l’entretien courant et les menues réparations ;</li><li>s’assurer contre les risques locatifs et en justifier à chaque date anniversaire ;</li><li>ne pas sous-louer ni céder le bail sans l’accord écrit du bailleur ;</li><li>laisser exécuter les travaux nécessaires, après information préalable.</li></ul>',
)}

${art('Obligations du bailleur', '<ul><li>délivrer un logement en bon état d’usage et de réparation ;</li><li>assurer au locataire la jouissance paisible des lieux ;</li><li>effectuer les réparations autres que locatives ;</li><li>remettre gratuitement une quittance pour chaque paiement intégral.</li></ul>')}

${art(
  'Congé et résiliation',
  r === 'protege' ? rule('r-conge-locataire') : r === 'loi887' ? rule('r887-resiliation') : '<p>Le congé est délivré par lettre recommandée avec avis de réception ou par acte d’huissier, dans le délai convenu : <span class="blank">&nbsp;</span>.</p>',
)}

${d.clauses && d.clauses.length ? art('Conditions particulières', d.clauses.map((c) => `<p><span class="v">${esc(c.title)}.</span> ${esc(c.body)}</p>`).join('')) : ''}

${art('Élection de domicile', `<p>Pour l’exécution des présentes, le bailleur élit domicile chez son mandataire, ${esc(AGENCY.legal)}, et le locataire dans les lieux loués.</p>`)}

<section class="keep">
  <h2>Annexes</h2>
  <ul><li>État des lieux d’entrée</li><li>Attestation d’assurance du locataire</li><li>Copie de la pièce d’identité du locataire</li>${r !== 'libre' ? '<li>Justificatifs d’éligibilité du locataire</li>' : ''}</ul>
  <p style="margin-top:14px">Fait à Monaco, le ${v(long(TODAY))}, en autant d’exemplaires originaux que de parties.</p>
  <div class="sign">
    <div><b>Le bailleur</b>ou son mandataire<br>Mention manuscrite « Lu et approuvé »</div>
    <div><b>Le locataire</b>${esc(tenantName ?? '')}<br>Mention manuscrite « Lu et approuvé »</div>
  </div>
</section>

<div class="foot">${esc(d.ref ?? 'Brouillon')} · Modèle fictif généré par la maquette LocMate · ${esc(regimeMeta[r].label)}</div>`

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Contrat ${esc(d.ref ?? 'brouillon')}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}

/** Aperçu A4 plein écran, avec impression et téléchargement. */
export function HtmlPrintPreview({ html, name, title, sub, open, onClose, extra }: { html: string; name: string; title: string; sub: string; open: boolean; onClose: () => void; extra?: ReactNode }) {
  useEsc(open, onClose)
  const frame = useRef<HTMLIFrameElement>(null)
  const toast = useStore((s) => s.toast)

  const download = () => {
    try {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
      a.download = name
      a.click()
      toast({ title: 'Contrat téléchargé', description: `${name} · ouvrez-le puis imprimez-le` })
    } catch {
      toast({ title: 'Téléchargement impossible', description: 'Votre navigateur a bloqué le fichier' })
    }
  }
  const print = () => {
    try {
      const w = frame.current?.contentWindow
      if (!w) throw new Error()
      w.focus()
      w.print()
    } catch {
      download()
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && !!html && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] flex flex-col bg-navy/70 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3 bg-white px-5 py-3 shadow-sm">
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">{title}</div>
              <div className="truncate text-[13px] text-muted">{sub}</div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {extra ?? (
                <Button variant="secondary" icon={<Download size={16} />} onClick={download}>
                  <span className="hidden sm:inline">Télécharger</span>
                </Button>
              )}
              <Button variant="brand" icon={<Printer size={16} />} onClick={print}>
                Imprimer
              </Button>
              <button onClick={onClose} aria-label="Fermer" className="ml-1 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-frost hover:text-ink">
                <X size={18} />
              </button>
            </div>
          </div>
          <iframe ref={frame} title="Document imprimable" srcDoc={html} className="min-h-0 w-full flex-1 border-0" />
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function LeasePrintPreview({ d, basis, open, onClose }: { d: LeaseDocData | null; basis?: string; open: boolean; onClose: () => void }) {
  const html = useMemo(() => (d ? leaseHtml(d, { basis }) : ''), [d, basis])
  return <HtmlPrintPreview html={html} name={`contrat-${(d?.ref ?? 'brouillon').toLowerCase()}.html`} title={`Contrat ${d?.ref ?? 'brouillon'} · aperçu avant impression`} sub="Format A4 · modèle de démonstration à valider juridiquement" open={open} onClose={onClose} />
}
