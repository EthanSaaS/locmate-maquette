/**
 * Édition MVP : écrans repris du zip « LocMate · Nouveau bien + Parcours locatif » (voir graft.jsx).
 * Chargés à la demande pour ne pas alourdir le reste de la démo.
 */
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'

const load = (k: 'NouveauBien' | 'ParcoursLocatif' | 'BanqueModeles') =>
  // graft.jsx est du JavaScript généré, sans types
  // @ts-expect-error module JavaScript non typé
  lazy(() => import('./graft.jsx').then((m: Record<string, ComponentType>) => ({ default: m[k] })))
const NB = load('NouveauBien')
const PL = load('ParcoursLocatif')
const BM = load('BanqueModeles')

function Frame({ children }: { children: ReactNode }) {
  return (
    <div data-proto-screen className="contents">
      <Suspense fallback={<div className="flex h-full items-center justify-center text-[14px] text-muted">Chargement…</div>}>{children}</Suspense>
    </div>
  )
}
export const ProtoNouveauBien = () => <Frame><NB /></Frame>
export const ProtoParcoursLocatif = () => <Frame><PL /></Frame>
export const ProtoBanqueModeles = () => <Frame><BM /></Frame>

/** Ce que le prototype garde dans le navigateur (modèles modifiés, copies, mandats, baux) : effacé à la remise à zéro de la démo. */
export function clearProtoStorage() {
  try {
    Object.keys(localStorage)
      .filter((k) => /^locmate-(modeles|copies|noms|choix|logos|mandat-html-|bail-ov-|bail-libre-)/.test(k))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* stockage indisponible */
  }
}
