import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROLES, type Perm } from '../data/team'
import { useMe, usePerm } from '../store/store'
import { Button } from './kit'
import { Page } from './Shell'

/** Page réservée : affichée à la place du contenu si le rôle n'a pas le droit. */
export function Guard({ perm, children }: { perm: Perm; children: ReactNode }) {
  const ok = usePerm(perm)
  const me = useMe()
  const nav = useNavigate()
  if (ok) return <>{children}</>
  return (
    <Page width={640}>
      <div className="mt-16 flex flex-col items-center text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-frost text-brand">
          <Lock size={26} />
        </span>
        <h1 className="mt-6 text-[30px] font-bold tracking-[-0.03em]">Accès réservé</h1>
        <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-muted">
          Votre compte <b className="text-ink">{ROLES[me.role].label}</b> n’a pas accès à cette partie. Un administrateur de l’agence peut modifier vos droits dans Équipe et accès.
        </p>
        <Button className="mt-8" onClick={() => nav('/')}>
          Retour à la carte
        </Button>
      </div>
    </Page>
  )
}
