/**
 * Proposition commerciale et mandat de gestion (parcours Growth) en HTML A4 imprimable.
 * Modèles de démonstration : le mandat doit être validé juridiquement avant tout usage réel.
 * Le bail n'est pas généré ici : il reste dans le parcours de mise en location.
 */
import type { GrowthDoc, Prospect, Visit } from '../data/growth'
import { CONDITION } from '../data/growth'
import { potentialFees } from '../data/growth'
import { TODAY } from '../data/seed'
import type { AgencyProfile } from '../data/team'
import type { Building, Lot } from '../data/types'
import { eur, fmtDate } from './format'
import { CSS, agencyLogoHtml, esc, madeByHtml } from '../ui/LeasePrint'

export function growthDocHtml(doc: GrowthDoc, p: Prospect, agency: AgencyProfile, building?: Building, visit?: Visit) {
  const isMandat = doc.kind === 'mandat'
  const fees = potentialFees({ lots: p.lots, rentEstimate: p.rentEstimate, rate: doc.rate })
  const bien = building ? `${esc(building.name)}, ${esc(building.address)}, 98000 Monaco${p.units.length ? ` · lot${p.units.length > 1 ? 's' : ''} ${esc(p.units.join(', '))}` : ''}` : `${esc(p.address ?? p.quartier)} · ${p.lots} lot${p.lots > 1 ? 's' : ''}`
  const head = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.carte)}</div></div><div class="ref">${isMandat ? 'Mandat' : 'Proposition'} <b>${esc(doc.id.toUpperCase())}</b><br>Établi le ${esc(fmtDate(doc.date, 'long'))}<br>${esc(agency.email)}</div></div>`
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
${art('Votre bien', `<p>${bien}${p.propertyType ? ` · ${esc(p.propertyType)}` : ''}${p.surface ? ` · environ ${p.surface} m²` : ''}.</p>${visit ? `<p>Visité le ${esc(fmtDate(visit.date, 'long'))}${visit.condition ? ` · ${esc(CONDITION[visit.condition].toLowerCase())}` : ''}${visit.equipments.length ? ` · ${esc(visit.equipments.join(', ').toLowerCase())}` : ''}.</p>${visit.notesPublic ? `<p>${esc(visit.notesPublic)}</p>` : ''}` : ''}`)}
${art('Ce que nous faisons pour vous', services)}
${art('Nos honoraires', money)}
${art('La suite', '<p>Si cette proposition vous convient, nous préparons le mandat de gestion à signer. Votre bien rejoint ensuite notre gestion : vous suivez loyers, relevés et interventions depuis votre espace propriétaire en ligne.</p>')}
<div class="foot">Proposition valable 30 jours · ${esc(agency.name)} · document de démonstration</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${isMandat ? 'Mandat' : 'Proposition'} ${esc(p.name)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}

/** Fiche de visite : document commercial (ce n'est pas un état des lieux). */
export function visitHtml(v: Visit, p: { name: string; email?: string; phone?: string }, agency: AgencyProfile, internal: boolean) {
  const pr = v.property
  const row = (k: string, val?: string | number) => (val === undefined || val === '' ? '' : `<tr><td>${esc(k)}</td><td>${esc(val)}</td></tr>`)
  const photos = v.photos.length ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 10px">${v.photos.slice(0, 6).map((ph) => `<figure style="margin:0"><img src="${ph.src}" style="width:100%;height:150px;object-fit:cover;border-radius:8px"/><figcaption style="font-size:8pt;color:#7a8599">${ph.room ? `<b>${esc(ph.room)}</b> · ` : ''}${esc(ph.label)}${ph.demo ? ' · visuel de démonstration' : ''}</figcaption></figure>`).join('')}</div>` : '<p>Aucune photo.</p>'
  const body = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.phone)}</div></div><div class="ref">Fiche de visite<br>Le ${esc(fmtDate(v.date, 'long'))}<br>par ${esc(v.by)}</div></div>
<div class="warn">${internal ? 'Version interne : contient des notes réservées à l’agence. Ne pas transmettre au propriétaire.' : 'Fiche commerciale de visite. Ce document n’est pas un état des lieux.'}</div>
<div class="title"><div class="k">Fiche de visite</div><h1>${esc(pr.buildingName || pr.address)}${pr.unit ? ` · ${esc(pr.unit)}` : ''}</h1><div class="r">${esc(pr.quartier)}</div></div>
<section><h2>Propriétaire</h2><p><span class="v">${esc(p.name)}</span>${p.email ? ` · ${esc(p.email)}` : ''}${p.phone ? ` · ${esc(p.phone)}` : ''}</p></section>
<section><h2>Le bien</h2><table class="money">${row('Adresse', `${pr.address}, 98000 Monaco`)}${row('Étage', pr.floor === undefined ? undefined : pr.floor === 0 ? 'Rez-de-chaussée' : `${pr.floor}e`)}${row('Type', pr.type)}${row('Surface', pr.surface ? `${pr.surface} m²` : undefined)}${row('Pièces', pr.rooms)}${row('Chambres', pr.bedrooms)}${row('Salles de bains', pr.bathrooms)}${row('WC', pr.toilets)}${row('Cuisine', pr.kitchen)}${row('Meublé', pr.furnished === undefined ? undefined : pr.furnished ? 'Oui' : 'Non')}${row('Annexes', pr.annexes?.join(', '))}${row('État général', v.condition ? CONDITION[v.condition] : undefined)}${row('Équipements', v.equipments.join(', '))}${row('Points forts', v.highlights?.join(', '))}${internal ? row('Immeuble', pr.buildingInfo) : ''}</table></section>
<section><h2>Photos</h2>${photos}</section>
<section><h2>Observations</h2>${v.notesPublic ? `<p>${esc(v.notesPublic)}</p>` : ''}${v.works ? `<p><span class="v">Travaux éventuels :</span> ${esc(v.works)}</p>` : ''}${v.toCheck ? `<p><span class="v">À vérifier :</span> ${esc(v.toCheck)}</p>` : ''}</section>
<section><h2>Informations locatives</h2><table class="money">${row('Loyer mensuel envisagé', v.rent ? eur(v.rent) : undefined)}${row('Charges estimées', v.charges ? eur(v.charges) : undefined)}${row('Budget travaux avant location', v.worksBudget ? eur(v.worksBudget) : undefined)}${row('Disponibilité', v.availability ? fmtDate(v.availability, 'long') : undefined)}${row('Dépôt de garantie envisagé', v.deposit ? eur(v.deposit) : undefined)}${row('Nature des charges', v.chargesKind)}${row('Type de bail envisagé', v.leaseType)}${row('Durée envisagée', v.leaseDuration)}${row('Conditions', v.conditions)}${row('Honoraires de gestion proposés', `${String(v.rate).replace('.', ',')} % TTC des loyers encaissés`)}${row('Autres particularités', v.otherFinancial)}</table>${v.fin && Object.values(v.fin).some((x) => x !== 'confirme') ? `<p style="font-size:8.5pt;color:#b54708">Éléments proposés par l’agence ou restant à valider : ${esc((Object.entries(v.fin) as [string, string][]).filter(([, x]) => x !== 'confirme').map(([k, x]) => `${({ rent: 'loyer', charges: 'charges', deposit: 'dépôt de garantie', rate: 'honoraires', leaseType: 'type de bail', availability: 'disponibilité' } as Record<string, string>)[k]} (${x === 'propose' ? 'proposé' : 'à valider'})`).join(', '))}.</p>` : ''}${v.docsMissing?.length ? `<p><span class="v">Documents à obtenir :</span> ${esc(v.docsMissing.join(', '))}</p>` : ''}<p style="font-size:8.5pt;color:#7a8599">Loyer envisagé indiqué par le propriétaire ou l’agence : ce n’est pas une estimation de marché.</p></section>
${internal && v.notesInternal ? `<section><h2>Notes internes</h2><p>${esc(v.notesInternal)}</p></section>` : ''}
<div class="foot">Fiche de visite · ${esc(agency.name)} · document de démonstration</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche de visite ${esc(p.name)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}

/** Informations obligatoires avant de préparer ou d'envoyer un mandat. */
export function mandateMissing(p: Prospect, building?: Building) {
  const m: string[] = []
  if (!p.name.trim()) m.push('Nom du propriétaire')
  if (!p.email && !p.phone) m.push('Coordonnées du propriétaire')
  if (!building && !p.address) m.push('Adresse du bien')
  if (building && !p.units.length) m.push('Numéro du lot')
  if (!p.rentEstimate) m.push('Loyer envisagé')
  if (!p.rate) m.push('Taux d’honoraires')
  return m
}

/** Proposition de location (annonce et conditions) générée depuis la fiche du bien, sans ressaisie. */
export function rentalProposalHtml(lot: Lot, building: Building, agency: AgencyProfile, v?: Visit) {
  const d = lot.details ?? {}
  const row = (k: string, val?: string | number) => (val === undefined || val === '' ? '' : `<tr><td>${esc(k)}</td><td>${esc(val)}</td></tr>`)
  const photos = v?.photos.length ? `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:6px 0 10px">${v.photos.slice(0, 6).map((ph) => `<figure style="margin:0"><img src="${ph.src}" style="width:100%;height:110px;object-fit:cover;border-radius:8px"/><figcaption style="font-size:8pt;color:#7a8599">${esc(ph.room ?? ph.label)}${ph.demo ? ' · visuel de démonstration' : ''}</figcaption></figure>`).join('')}</div>` : ''
  const floor = lot.floor === 0 ? 'Rez-de-chaussée' : `${lot.floor}e étage`
  const body = `<div class="head"><div class="agency">${agencyLogoHtml()}<div><b>${esc(agency.legal)}</b><br>${esc(agency.address)}<br>${esc(agency.phone)}</div></div><div class="ref">Proposition de location<br>Le ${esc(fmtDate(TODAY, 'long'))}</div></div>
<div class="warn">Document de démonstration : conditions à confirmer par l’agence et le propriétaire avant toute diffusion.</div>
<div class="title"><div class="k">À louer</div><h1>${esc(lot.type)} · ${lot.surface} m²</h1><div class="r">${esc(building.name)} · ${esc(building.quartier)}</div></div>
${photos}
<section><h2>Le logement</h2><table class="money">${row('Adresse', `${building.address}, 98000 Monaco`)}${row('Étage', floor)}${row('Surface', `${lot.surface} m²`)}${row('Pièces', lot.rooms)}${row('Chambres', d.bedrooms)}${row('Salles de bains', d.bathrooms)}${row('Cuisine', d.kitchen)}${row('Meublé', d.furnished === undefined ? undefined : d.furnished ? 'Oui' : 'Non')}${row('Annexes', lot.annexes.join(', '))}${row('Équipements', d.equipments?.join(', '))}</table>${d.notes ? `<p>${esc(d.notes)}</p>` : ''}</section>
<section><h2>Conditions</h2><table class="money">${row('Loyer mensuel', eur(lot.rent))}${row('Provision sur charges', eur(lot.charges))}<tr class="t"><td>Total mensuel</td><td>${esc(eur(lot.rent + lot.charges))}</td></tr>${row('Dépôt de garantie', d.deposit ? eur(d.deposit) : undefined)}${row('Disponibilité', d.availability ? fmtDate(d.availability, 'long') : 'À convenir')}</table><p style="font-size:8.5pt;color:#7a8599">Régime locatif à confirmer · pièces du dossier locataire listées par l’agence.</p></section>
<div class="foot">Proposition de location · ${esc(agency.name)} · document de démonstration</div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Proposition de location ${esc(building.name)} ${esc(lot.number)}</title><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button></div><div class="sheet">${body}${madeByHtml()}</div><script>try{if(window.frameElement)document.querySelector('.bar').remove()}catch(e){}</script></body></html>`
}
