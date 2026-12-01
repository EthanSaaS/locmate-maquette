// Génère src/proto/graft.jsx : le code des écrans du zip (Nouveau bien, Parcours locatif, Banque de modèles)
// et tout ce dont ils dépendent, avec React, le routeur et les stores rebranchés sur ceux de la maquette.
const fs = require('fs'); const path = require('path')
const [M, SRC, DECLS, OUT] = process.argv.slice(2)
const req = (m) => require(path.join(M, 'node_modules', m))
const parser = req('@babel/parser'); const generate = req('@babel/generator').default
const src = fs.readFileSync(SRC, 'utf8'); const decls = JSON.parse(fs.readFileSync(DECLS, 'utf8'))
const by = new Map(); decls.forEach((d) => d.names.forEach((n) => by.set(n, d)))
const STOP = { V: 'react*', ZC: 'react*', ig: 'react*', e: 'jsx*', _1: 'react-dom*', gn: 'useNavigate', qr: 'useSearchParams', U: 'useStore', OS: 'useDrafts', O0: 'useParcours', p1: 'useInstall', Ra: 'AGENCY' }
const ROOTS = ['iee', 'Uoe', 'BanqueModeles']
const SIDE = decls.filter((d) => d.names.length === 0 && (d.line === 116887 || d.line === 116921)) // alignement + styles
const seen = new Set(); const q = [...ROOTS.map((r) => by.get(r)), ...SIDE]
while (q.length) { const d = q.pop(); if (!d || seen.has(d)) continue; seen.add(d); for (const r of d.refs) { if (STOP[r]) continue; const t = by.get(r); if (t && !seen.has(t)) q.push(t) } }
// Instructions d'initialisation (bibliothèques, registres) qui ne touchent que du code greffé
const EXCLUDE = new Set([116879, 116880, 116926, 117763, 117767])
let added = 0
const pull = (d) => { const q2 = [d]; while (q2.length) { const x = q2.pop(); if (seen.has(x)) continue; seen.add(x); for (const r of x.refs) { if (STOP[r]) continue; const t = by.get(r); if (t && !seen.has(t)) q2.push(t) } } }
for (let pass = 0; pass < 8; pass++) {
  for (const d of decls) {
    if (d.names.length || seen.has(d) || EXCLUDE.has(d.line)) continue
    if (d.line >= 10392 && d.line < 13300) continue // mutations des données de démonstration : celles de la maquette font foi
    const refs = d.refs.filter((r) => !STOP[r])
    if (!refs.some((r) => by.has(r) && seen.has(by.get(r)))) continue
    pull(d); added++
  }
}
console.log('init statements added', added)
const list = [...seen].sort((a, b) => a.i - b.i)
let out = []
for (const d of list) {
  let code = src.slice(d.start, d.end)
  if (d.names.some((n) => STOP[n])) {
    const st = parser.parse(code, { sourceType: 'module', plugins: ['jsx'], errorRecovery: true }).program.body[0]
    if (st.type !== 'VariableDeclaration') throw new Error('stop name in non-var ' + d.names)
    st.declarations = st.declarations.filter((x) => !(x.id.type === 'Identifier' && STOP[x.id.name]))
    if (!st.declarations.length) continue
    code = generate(st).code
  }
  out.push(code)
}
let body = out.join('\n')
// Image du personnage : l'import de la maquette
body = body.replace(/new URL\("mate-base-[^"]+\.png", import\.meta\.url\)\.href/, 'mateBase')
// pdf.js (logos lus dans un PDF) : fichiers servis à côté de la page (public/pdfjs)
body = body.replace('await import("./pdfjs/pdf.min.mjs")', 'await import(/* @vite-ignore */ new URL("pdfjs/pdf.min.mjs", document.baseURI).href)')
body = body.replace('new URL("./pdfjs/pdf.worker.min.mjs", import.meta.url).href', 'new URL("pdfjs/pdf.worker.min.mjs", document.baseURI).href')
// L'alignement automatique du prototype ne s'applique qu'à ses écrans
body = body.replace('const run = () => {\n      raf = 0;', 'const run = () => {\n      raf = 0;\n      if (!document.querySelector("[data-proto-screen]")) return;')
if (!body.includes('if (!document.querySelector("[data-proto-screen]")) return;')) throw new Error('alignement non cantonné')
const head = `// @ts-nocheck
/* eslint-disable */
/**
 * GÉNÉRÉ — ne pas modifier à la main.
 * Écrans « Nouveau bien », « Parcours locatif » et « Banque de modèles » repris tels quels du zip
 * « LocMate · Nouveau bien + Parcours locatif » (build du 29/11/2026), avec tout le code dont ils dépendent.
 * React, le routeur, le store, les brouillons, les parcours, l'installation et AGENCY sont ceux de la maquette :
 * un bien créé ou un parcours terminé ici se retrouve sur la carte. Générateur : scratchpad graft/gen.cjs.
 */
import * as V from 'react'
import * as e from 'react/jsx-runtime'
import * as _1 from 'react-dom'
import { useNavigate as gn, useSearchParams as qr } from 'react-router-dom'
import { useStore as U } from '../store/store'
import { useDrafts as OS } from '../domain/onboarding'
import { useParcours as O0 } from '../domain/parcours'
import { useInstall as p1 } from '../domain/install'
import { AGENCY as Ra } from '../data/seed'
import mateBase from '../assets/mate-base.png'
const ZC = V
const ig = V
`
const tail = `
export { iee as NouveauBien, Uoe as ParcoursLocatif, BanqueModeles }
`
fs.writeFileSync(OUT, head + body + tail)
console.log('statements', list.length, 'bytes', (head + body + tail).length)
