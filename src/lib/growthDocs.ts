/**
 * Proposition commerciale et mandat de gestion (parcours Growth) en HTML A4 imprimable.
 * Modèles de démonstration : le mandat doit être validé juridiquement avant tout usage réel.
 * Le bail n'est pas généré ici : il reste dans le parcours de mise en location.
 */
import type { GrowthDoc, Prospect } from '../data/growth'
import { potentialFees } from '../data/growth'
import { TODAY } from '../data/seed'
import type { AgencyProfile } from '../data/team'
import type { Building } from '../data/types'
import { eur, fmtDate } from './format'
import { CSS, MARK, esc } from '../ui/LeasePrint'

export function growthDocHtml(doc: GrowthDoc, p: Prospect, agency: AgencyProfile, building?: Building) {
  const isMandat = doc.kind === 'mandat'
  const fees = potentialFees({ lots: p.lots, rentEstimate: p.rentEstimate, rate: doc.rate })
  const bien = building ? `${esc(building.name)}, ${esc(building.address)}, 98000 Monaco${p.units.length ? ` · lot${p.units.length > 1 ? 's' : ''} ${esc(p.units.join(', '))}` : ''}` : `${esc(p.address ?? p.quartier)} · ${p.lots} lot${p.lots > 1 ? 's' : ''}`
  const head = `<div class="head"><div class="agency">${MARK}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.carte)}</div></div><div class="ref">${isMandat ? 'Mandat' : 'Proposition'} <b>${esc(doc.id.toUpperCase())}</b><br>Établi le ${esc(fmtDate(doc.date, 'long'))}<br>${esc(agency.email)}</div></div>`
  const warn = `<div class="warn">${isMandat ? 'Modèle de mandat de démonstration : fictif et sans valeur juridique. À faire valider par un professionnel du droit monégasque avant toute utilisation. La signature se fait hors de LocMate.' : 'Document de démonstration. Les montants sont des hypothèses fondées sur les loyers indiqués, pas une garantie de revenus.'}</div>`
  const parties = `<div class="parties"><div class="party"><div class="l">${isMandat ? 'Le mandant (propriétaire)' : 'Proposition établie pour'}</div><span class="v">${esc(p.name)}</span>${p.email ? `<br>${esc(p.email)}` : ''}${p.phone ? ` · ${esc(p.phone)}` : ''}</div><div class="party"><div class="l">${isMandat ? 'Le mandataire (agence)' : 'Par'}</div><span class="v">${esc(agency.legal)}</span>, ${esc(agency.address)}, titulaire de la ${esc(agency.carte.replace(/^Carte/, 'carte'))}${agency.guarantee ? `, garantie financière : ${esc(agency.guarantee)}` : ''}.</div></div>`
  const services = `<ul>${doc.services.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
  const money = `<table class="money"><tr><td>Lots concernés</td><td>${p.lots}</td></tr><tr><td>Loyer mensuel ${isMandat ? 'retenu' : 'estimé'} par lot</td><td>${esc(eur(p.rentEstimate))}</td></tr><tr><td>Honoraires de gestion</td><td>${String(doc.rate).replace('.', ',')} % TTC des loyers encaissés</td></tr><tr class="t"><td>Honoraires annuels indicatifs</td><td>${esc(eur(fees))}</td></tr></table>`
  let n = 0
  const art = (t: string, b: string) => `<section><h2>${isMandat ? `Article ${++n} · ` : ''}${esc(t)}</h2>${b}</section>`
  const body = isMandat
    ? `${head}${warn}<div class="title"><div class="k">Principauté de Monaco</div><h1>Mandat de gestion locative</h1><div class="r">Modèle à valider</div></div>${parties}
${art('Objet', `<p>Le mandant confie au mandataire, qui l’accepte, la gestion locative du bien suivant : ${bien}.</p>`)}
${art('Missions confiées', services)}
${art('Rémunération', money + '<p>Les honoraires sont prélevés sur les loyers encaissés, au moment du reversement, et détaillés sur chaque relevé de gestion.</p>')}
${art('Reversements et relevés', `<p>Les sommes encaissées sont reversées au mandant le ${esc('10')} de chaque mois, accompagnées d’un relevé de gestion détaillé.</p>`)}
${art('Durée', '<p>Le mandat est conclu pour une durée d’un an à compter de sa signature, renouvelable par tacite reconduction, sauf dénonciation dans les conditions prévues par le modèle validé de l’agence.</p>')}
<section class="keep"><p style="margin-top:14px">Fait à Monaco, le ${esc(fmtDate(TODAY, 'long'))}, en deux exemplaires.</p><div class="sign"><div><b>Le mandant</b>${esc(p.name)}<br>« Bon pour mandat »</div><div><b>Le mandataire</b>${esc(agency.legal)}</div></div></section>
<div class="foot">${esc(doc.id.toUpperCase())} · Modèle de démonstration généré par LocMate</div>`
    : `${head}${warn}<div class="title"><div class="k">Proposition de gestion locative</div><h1>${esc(p.name)}</h1><div class="r">${esc(agency.name)}</div></div>${parties}
${art('Votre bien', `<p>${bien}${p.propertyType ? ` · ${esc(p.propertyType)}` : ''}${p.surface ? ` · environ ${p.surface} m²` : ''}.</p>`)}
${art('Ce que nous faisons pour vous', services)}
${art('Nos honoraires', money)}
${art('La suite', '<p>Si cette proposition vous convient, nous préparons le mandat de gestion à signer. Votre bien rejoint ensuite notre gestion : vous suivez loyers, relevés et interventions depuis votre espace propriétaire en ligne.</p>')}
<div class="foot">Proposition valable 30 jours · ${esc(agency.name)} · document de démonstration</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${isMandat ? 'Mandat' : 'Proposition'} ${esc(p.name)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}
