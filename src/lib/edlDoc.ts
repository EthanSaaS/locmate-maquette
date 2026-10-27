/**
 * Document d'état des lieux (HTML A4 imprimable en PDF), produit depuis les données saisies sur le téléphone.
 * Modèle de démonstration : contenu et procédure de signature à valider avec un conseil (pratiques monégasques).
 */
import { STATE, VERDICT, anomalies, contentHash, entryItem, type Edl } from '../data/edl'
import type { AgencyProfile } from '../data/team'
import type { Building, Lot } from '../data/types'
import { fmtDate } from './format'
import { CSS, agencyLogoHtml, esc, madeByHtml } from '../ui/LeasePrint'

const EXTRA_CSS = `
.st{display:inline-block;padding:1px 7px;border-radius:99px;font-size:8pt;font-weight:600;white-space:nowrap}
.st-ok{background:#e7f7ef;color:#0f7a4a}.st-neutral{background:#eef1f6;color:#4a5568}.st-warn{background:#fff3df;color:#b54708}.st-crit{background:#fde8e8;color:#b42318}.st-none{background:#f4f5f8;color:#9aa3b2}
table.edl{width:100%;border-collapse:collapse;font-size:9pt;margin:4px 0 10px}
table.edl th{text-align:left;font-size:7.5pt;color:#7a8599;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #e3e7ee;padding:4px 6px}
table.edl td{border-bottom:1px solid #eef1f5;padding:5px 6px;vertical-align:top}
.ph{display:flex;gap:4px;flex-wrap:wrap;margin-top:3px}.ph img{width:86px;height:64px;object-fit:cover;border-radius:5px}
.sig{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:8px}.sig div{border:1px solid #e3e7ee;border-radius:10px;padding:10px;min-height:96px;font-size:9pt}.sig img{height:52px;display:block;margin-top:4px}
.room{page-break-inside:avoid}
`

const badge = (state?: keyof typeof STATE) => (state ? `<span class="st st-${STATE[state].tone}">${esc(STATE[state].label)}</span>` : '<span class="st st-none">Non contrôlé</span>')

export function edlHtml(e: Edl, lot: Lot, b: Building, agency: AgencyProfile, entry?: Edl) {
  const sortie = e.kind === 'sortie'
  const title = sortie ? 'État des lieux de sortie' : 'État des lieux d’entrée'
  const an = anomalies(e)
  const notChecked = e.rooms.flatMap((r) => r.items.filter((i) => !i.state).map((i) => `${r.name} · ${i.label}`))
  const rooms = e.rooms
    .map((r) => {
      const rows = r.items
        .map((i) => {
          const before = sortie ? entryItem(entry, r.name, i.label) : undefined
          const photos = (list: { src: string }[]) => (list.length ? `<div class="ph">${list.slice(0, 4).map((p) => `<img src="${p.src}"/>`).join('')}</div>` : '')
          return `<tr><td><b>${esc(i.label)}</b>${i.added ? ' <span style="color:#7a8599">(ajouté)</span>' : ''}</td>${sortie ? `<td>${badge(before?.state)}${before?.note ? `<div style="color:#5a6478;font-size:8pt;margin-top:2px">${esc(before.note)}</div>` : ''}${photos(before?.photos ?? [])}</td>` : ''}<td>${badge(i.state)}${i.note ? `<div style="margin-top:2px">${esc(i.note)}</div>` : ''}${photos(i.photos)}</td>${sortie ? `<td>${i.verdict ? `<span class="st st-${VERDICT[i.verdict].tone}">${esc(VERDICT[i.verdict].label)}</span>` : '—'}</td>` : ''}</tr>`
        })
        .join('')
      return `<section class="room"><h2>${esc(r.name)}</h2><table class="edl"><tr><th style="width:30%">Élément</th>${sortie ? '<th>À l’entrée</th>' : ''}<th>${sortie ? 'À la sortie' : 'État constaté'}</th>${sortie ? '<th style="width:16%">Lecture</th>' : ''}</tr>${rows}</table>${r.note ? `<p><span class="v">Observation :</span> ${esc(r.note)}</p>` : ''}</section>`
    })
    .join('')
  const meters = `<table class="edl"><tr><th>Compteur</th><th>N°</th>${sortie ? '<th>Index d’entrée</th>' : ''}<th>Index relevé</th></tr>${e.meters.map((m) => `<tr><td>${esc(m.label)}</td><td>${esc(m.number ?? '—')}</td>${sortie ? `<td>${esc(entry?.meters.find((x) => x.label === m.label)?.index ?? '—')}</td>` : ''}<td><b>${esc(m.index ?? 'Non relevé')}</b>${m.photo ? `<div class="ph"><img src="${m.photo.src}"/></div>` : ''}</td></tr>`).join('')}</table>`
  const keys = `<table class="edl"><tr><th>Clés et accès</th>${sortie ? '<th>Remis à l’entrée</th>' : ''}<th>${sortie ? 'Restitués' : 'Remis'}</th></tr>${e.keys.map((k) => `<tr><td>${esc(k.label)}</td>${sortie ? `<td>${entry?.keys.find((x) => x.label === k.label)?.qty ?? '—'}</td>` : ''}<td><b>${k.qty ?? '—'}</b></td></tr>`).join('')}</table>`
  const sig = (role: Edl['signatures'][number]['role'], label: string) => {
    const s = e.signatures.find((x) => x.role === role)
    return `<div><b>${esc(label)}</b><br>${s ? `${esc(s.name)} · signé le ${esc(fmtDate(s.at.slice(0, 10), 'long'))} à ${esc(s.at.slice(11, 16))}${s.image ? `<img src="${s.image}"/>` : '<br><i style="color:#7a8599">Signature manuscrite sur écran</i>'}` : '<span style="color:#9aa3b2">En attente de signature</span>'}</div>`
  }
  const cleanliness = { propre: 'Propre', a_nettoyer: 'À nettoyer', sale: 'Sale' }
  const body = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.phone)}</div></div><div class="ref">${esc(title)}<br>Le ${esc(fmtDate(e.date, 'long'))}<br>par ${esc(e.by)}</div></div>
<div class="title"><div class="k">${esc(title)}</div><h1>${esc(b.name)} · ${esc(lot.number)}</h1><div class="r">${esc(b.address)}, 98000 Monaco · ${esc(lot.type)} · ${lot.surface} m²</div></div>
<section><h2>Parties</h2><table class="money"><tr><td>Bailleur</td><td>${esc(e.ownerName)}, représenté par ${esc(agency.legal)}</td></tr><tr><td>Locataire</td><td>${esc(e.tenantName)}</td></tr>${sortie && entry ? `<tr><td>État des lieux d’entrée de référence</td><td>${esc(fmtDate(entry.date, 'long'))}</td></tr>` : ''}${sortie && e.newAddress ? `<tr><td>Nouvelle adresse du locataire</td><td>${esc(e.newAddress)}</td></tr>` : ''}</table></section>
${an.length ? `<section><h2>${sortie ? 'Différences et anomalies relevées' : 'Anomalies relevées'}</h2><ul>${an.map(({ room, item }) => `<li><b>${esc(room.name)} · ${esc(item.label)}</b> : ${esc(item.state ? STATE[item.state].label : '')}${item.verdict ? ` · ${esc(VERDICT[item.verdict].label)}` : ''}${item.note ? ` — ${esc(item.note)}` : ''}</li>`).join('')}</ul>${sortie ? '<p style="font-size:8.5pt;color:#7a8599">La distinction entre usure normale et dégradation est établie par l’agent et contradictoirement avec le locataire ; elle ne vaut pas, à elle seule, décision de retenue sur le dépôt de garantie.</p>' : ''}</section>` : ''}
${rooms}
<section class="room"><h2>Compteurs</h2>${meters}</section>
<section class="room"><h2>Clés, badges et télécommandes</h2>${keys}</section>
<section class="room"><h2>Propreté et observations générales</h2><p>Propreté : <b>${esc(e.cleanliness ? cleanliness[e.cleanliness] : 'Non renseignée')}</b></p>${e.generalNote ? `<p>${esc(e.generalNote)}</p>` : ''}${notChecked.length ? `<p style="color:#b54708"><b>Éléments non contrôlés (${notChecked.length}) :</b> ${esc(notChecked.join(' ; '))}</p>` : ''}</section>
<section class="room"><h2>Signatures</h2><p style="font-size:8.5pt">Établi contradictoirement en présence des parties. Chaque partie reconnaît l’exactitude du présent état des lieux. Un exemplaire est remis à chacune.</p><div class="sig">${sig('agence', `Pour le bailleur · ${agency.name}`)}${sig('locataire', 'Le locataire')}</div><p style="font-size:7.5pt;color:#9aa3b2;margin-top:8px">Empreinte du document : ${contentHash(e)} · signatures manuscrites capturées sur l’écran du téléphone, horodatées. Procédure de signature et mentions à valider (règles applicables à Monaco) · document de démonstration.</p></section>
<div class="foot">${esc(title)} · ${esc(b.name)} ${esc(lot.number)} · ${esc(agency.name)}</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)} ${esc(b.name)} ${esc(lot.number)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}${EXTRA_CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}
