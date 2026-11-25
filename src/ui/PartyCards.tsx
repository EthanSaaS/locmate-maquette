/**
 * Cartes partagées des fiches Propriétaire et Locataire :
 * - Coordonnées modifiables directement dans la carte (« Modifier » → champs → Enregistrer) ;
 * - Documents de la personne, avec import (le fichier est rangé sur sa fiche, retrouvable ensuite).
 */
import { FileText, Pencil, Upload } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { TODAY } from '../data/seed'
import type { DocKind } from '../data/types'
import { fmtDate } from '../lib/format'
import { useStore } from '../store/store'
import { Button, cn } from './kit'

export type ContactField = { key: string; label: string; value: string; display?: string; type?: string; readOnly?: boolean }

export function ContactsCard({ title = 'Coordonnées', fields, onSave, extra }: { title?: string; fields: ContactField[]; onSave: (patch: Record<string, string>) => void; extra?: ReactNode }) {
  const toast = useStore((s) => s.toast)
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const start = () => (setDraft(Object.fromEntries(fields.filter((f) => !f.readOnly).map((f) => [f.key, f.value]))), setEdit(true))
  const save = () => {
    const patch = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()]))
    onSave(patch)
    setEdit(false)
    toast({ title: 'Coordonnées enregistrées', description: 'Reprises partout : avis, relevés, messages' })
  }
  return (
    <section className="card p-5" data-testid="contacts-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {!edit && (
          <button onClick={start} className="flex items-center gap-1.5 text-[13px] font-semibold text-brand" data-testid="contacts-edit">
            <Pencil size={13} /> Modifier
          </button>
        )}
      </div>
      {edit ? (
        <div className="mt-3 space-y-2.5">
          {fields
            .filter((f) => !f.readOnly)
            .map((f) => (
              <label key={f.key} className="grid grid-cols-[120px_1fr] items-center gap-3 text-[13.5px]">
                <span className="text-muted">{f.label}</span>
                <input type={f.type ?? 'text'} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} className="h-9 w-full rounded-lg border border-[#dfe4ee] bg-white px-3 text-[14px] outline-none focus:border-brand" />
              </label>
            ))}
          <div className="flex justify-end gap-2 pt-1">
            <Button size="sm" onClick={() => setEdit(false)}>
              Annuler
            </Button>
            <Button size="sm" variant="brand" onClick={save} data-testid="contacts-save">
              Enregistrer
            </Button>
          </div>
        </div>
      ) : (
        <dl className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
          {fields.map((f) => (
            <div key={f.key} className="flex justify-between gap-3 py-2">
              <dt className="shrink-0 text-muted">{f.label}</dt>
              <dd className={cn('truncate text-right font-semibold', !f.value && 'font-normal text-faint')}>{f.display ?? (f.value || 'à renseigner')}</dd>
            </div>
          ))}
        </dl>
      )}
      {extra}
    </section>
  )
}

const KINDS: DocKind[] = ["Pièce d'identité", 'Justificatif de domicile', 'Justificatif de revenus', 'RIB', 'Attestation assurance', 'Mandat', 'Bail', 'Autre document']

/** Documents rattachés à un propriétaire ou à un locataire, plus ceux générés par LocMate (mandat, bail, relevés…). */
export function PartyDocuments({ ownerId, tenantId, lotId, children }: { ownerId?: string; tenantId?: string; lotId?: string; children?: ReactNode }) {
  const docs = useStore((s) => s.documents).filter((d) => (ownerId ? d.ownerId === ownerId : d.tenantId === tenantId))
  const addDocument = useStore((s) => s.addDocument)
  const addEvent = useStore((s) => s.addEvent)
  const toast = useStore((s) => s.toast)
  const input = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<DocKind>(KINDS[0])
  const [picking, setPicking] = useState(false)
  const onFile = (f: File | undefined) => {
    if (!f) return
    const size = f.size > 1e6 ? `${(f.size / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(f.size / 1e3))} Ko`
    addDocument({ name: f.name.replace(/\.[^.]+$/, ''), kind, ownerId, tenantId, lotId, date: TODAY, size, status: 'recu' })
    addEvent({ date: TODAY, ownerId, tenantId, lotId, kind: 'document', label: `Document importé : ${kind} · ${f.name}`, actor: 'Agence' })
    toast({ title: 'Document importé', description: `${kind} · rangé sur la fiche` })
    setPicking(false)
    if (input.current) input.current.value = ''
  }
  return (
    <section className="card p-5" data-testid="party-documents">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold">Documents</h2>
        {!picking && (
          <button onClick={() => setPicking(true)} className="flex items-center gap-1.5 text-[13px] font-semibold text-brand" data-testid="doc-import">
            <Upload size={13} /> Importer
          </button>
        )}
      </div>
      {picking && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-mist/70 p-3 text-[13.5px]">
          <select value={kind} onChange={(e) => setKind(e.target.value as DocKind)} className="h-9 rounded-lg border border-[#dfe4ee] bg-white px-2 text-[13.5px] outline-none focus:border-brand" aria-label="Type de document">
            {KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <Button size="sm" variant="brand" icon={<Upload size={14} />} onClick={() => input.current?.click()}>
            Choisir le fichier
          </Button>
          <button onClick={() => setPicking(false)} className="text-[13px] font-semibold text-muted">
            Annuler
          </button>
          <input ref={input} type="file" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} data-testid="doc-file" />
        </div>
      )}
      <div className="mt-2 divide-y divide-[#eef1f6] text-[14px]">
        {children}
        {docs.map((d) => (
          <div key={d.id} className="flex items-center gap-3 py-2">
            <FileText size={15} className="shrink-0 text-faint" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{d.name}</span>
              <span className="block text-[12px] text-muted">
                {d.kind} · {fmtDate(d.date)} · {d.size}
              </span>
            </span>
            <button onClick={() => toast({ title: d.name, description: 'Aperçu du document · simulation' })} className="text-[13px] font-semibold text-brand">
              Ouvrir
            </button>
          </div>
        ))}
        {!docs.length && !children && <div className="py-3 text-[13px] text-muted">Aucun document pour l’instant. Importez une pièce d’identité, un RIB, une attestation…</div>}
      </div>
    </section>
  )
}
