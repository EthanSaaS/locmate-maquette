/**
 * Paramètres › Fiche du bien : la configuration par secteur, modifiable sans redéploiement.
 * Pour chaque secteur : loi affichée, modèle de bail, champs obligatoires / facultatifs / masqués, règles propres (à définir).
 * Liste des diagnostics obligatoires, commune aux secteurs. Export JSON de la configuration et des fiches.
 */
import { Download, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { TEMPLATES } from '../contracts/libre'
import { FIELDS, FIELD_STATE_LABEL, RULE_LABELS, SECTIONS, SECTORS, fieldState, type FieldState, type Sector } from '../domain/sheet'
import { useMe, useStore } from '../store/store'
import { Button, Input, Seg, Select, cn } from './kit'

const download = (name: string, data: unknown) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SectorSettings() {
  const cfg = useStore((s) => s.sectorConfig)
  const setCfg = useStore((s) => s.setSectorConfig)
  const reset = useStore((s) => s.resetSectorConfig)
  const lots = useStore((s) => s.lots)
  const toast = useStore((s) => s.toast)
  const admin = useMe().role === 'admin'
  const [sector, setSector] = useState<Sector>('libre')
  const [diag, setDiag] = useState('')
  const def = cfg.sectors[sector]
  const setDef = (patch: Partial<typeof def>) => setCfg({ ...cfg, sectors: { ...cfg.sectors, [sector]: { ...def, ...patch } } })
  const setField = (id: string, v: FieldState) => {
    const base = FIELDS.find((f) => f.id === id)!.def
    const fields = { ...def.fields }
    if (v === base) delete fields[id]
    else fields[id] = v
    setDef({ fields })
  }
  const without = lots.filter((l) => !(l.regime === 'libre' || l.regime === 'protege' || l.regime === 'loi887')).length
  return (
    <section className="mt-12" data-testid="sector-settings">
      <h2 className="mb-1 text-[17px] font-bold">Fiche du bien · configuration par secteur</h2>
      <p className="mb-4 text-[14px] text-muted">
        Le secteur décide des champs demandés dans la fiche et du modèle de bail. Les changements s’appliquent immédiatement à toutes les fiches, sans mise à jour du logiciel.
        {without > 0 && ` ${without} bien${without > 1 ? 's' : ''} sans secteur à compléter.`}
      </p>
      <div className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg value={sector} onChange={setSector} items={SECTORS.map((k) => ({ value: k, label: cfg.sectors[k].name }))} />
          {!admin && <span className="text-[12.5px] text-muted">Lecture seule : réservé à l’administrateur</span>}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Loi applicable (affichée dans la fiche)</span>
            <Input value={def.law} disabled={!admin} onChange={(e) => setDef({ law: e.target.value })} aria-label="Loi applicable" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[12.5px] font-medium text-muted">Modèle de bail proposé</span>
            <Select value={def.template ?? ''} disabled={!admin} onChange={(e) => setDef({ template: e.target.value || null })} aria-label="Modèle de bail du secteur">
              <option value="">Aucun modèle (« Modèle de bail non disponible pour ce secteur »)</option>
              {Object.values(TEMPLATES).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · v{t.version}
                </option>
              ))}
            </Select>
          </label>
        </div>

        <div className="mt-6 text-[13.5px] font-semibold">Champs de la fiche</div>
        <p className="text-[12.5px] text-muted">« bail » : repris dans le contrat. Un champ obligatoire et marqué « bail » doit être renseigné pour créer un bail.</p>
        <div className="mt-3 space-y-4">
          {SECTIONS.filter((s) => s.id !== 'documents').map((s) => (
            <div key={s.id}>
              <div className="mb-1 text-[12px] font-semibold tracking-wide text-faint uppercase">{s.title}</div>
              <div className="divide-y divide-line rounded-2xl border border-line">
                {FIELDS.filter((f) => f.section === s.id).map((f) => {
                  const st = fieldState(f, sector, cfg)
                  return (
                    <div key={f.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[13px]" data-testid={`cfg-${f.id}`}>
                      <span className="min-w-0 flex-1">
                        {f.label}
                        {f.bail && <span className="ml-1.5 rounded-full bg-frost px-1.5 py-px text-[10.5px] font-semibold text-electric">bail</span>}
                        {f.when && <span className="ml-1.5 text-[11px] text-faint">conditionnel</span>}
                      </span>
                      {f.def === 'locked' ? (
                        <span className="text-[12px] text-muted">Toujours obligatoire</span>
                      ) : (
                        <div className="flex gap-1">
                          {(['required', 'optional', 'hidden'] as FieldState[]).map((v) => (
                            <button key={v} disabled={!admin} onClick={() => setField(f.id, v)} className={cn('h-8 rounded-lg border px-2.5 text-[12px] font-semibold', st === v ? (v === 'hidden' ? 'border-line-strong bg-mist text-body' : 'border-brand bg-frost text-electric') : 'border-line bg-white text-muted', !admin && 'opacity-60')}>
                              {FIELD_STATE_LABEL[v]}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 text-[13.5px] font-semibold">Règles propres au {def.name.toLowerCase()}</div>
        <p className="text-[12.5px] text-muted">Emplacements à compléter par l’agence. LocMate n’en déduit aucun calcul : ils servent de référence aux gestionnaires et aux futurs modèles de bail.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.keys(RULE_LABELS).map((k) => (
            <label key={k} className="block">
              <span className="mb-1.5 block text-[12.5px] font-medium text-muted">{RULE_LABELS[k]}</span>
              <Input value={def.rules[k] ?? ''} disabled={!admin} onChange={(e) => setDef({ rules: { ...def.rules, [k]: e.target.value } })} placeholder="À définir" aria-label={`Règle ${RULE_LABELS[k]}`} />
            </label>
          ))}
        </div>

        <div className="mt-6 text-[13.5px] font-semibold">Diagnostics et documents obligatoires (tous secteurs)</div>
        <p className="text-[12.5px] text-muted">Chaque document ajouté ici apparaît dans la section Documents de chaque fiche.</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {cfg.diagnostics.map((d) => (
            <span key={d} className="flex h-8 items-center gap-1 rounded-full bg-frost pr-1.5 pl-3 text-[12.5px] font-semibold text-electric">
              {d}
              {admin && (
                <button onClick={() => setCfg({ ...cfg, diagnostics: cfg.diagnostics.filter((x) => x !== d) })} aria-label={`Retirer ${d}`}>
                  <X size={13} />
                </button>
              )}
            </span>
          ))}
          {!cfg.diagnostics.length && <span className="text-[12.5px] text-faint">Aucun pour l’instant.</span>}
        </div>
        {admin && (
          <div className="mt-2 flex gap-2">
            <Input value={diag} onChange={(e) => setDiag(e.target.value)} placeholder="Ex. Diagnostic amiante" aria-label="Nouveau diagnostic" className="h-10" />
            <Button size="sm" disabled={diag.trim().length < 3 || cfg.diagnostics.includes(diag.trim())} onClick={() => (setCfg({ ...cfg, diagnostics: [...cfg.diagnostics, diag.trim()] }), setDiag(''))}>
              Ajouter
            </Button>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" icon={<Download size={14} />} onClick={() => download('locmate-configuration-secteurs.json', cfg)}>
            Exporter la configuration
          </Button>
          <Button size="sm" icon={<Download size={14} />} onClick={() => download('locmate-fiches-biens.json', lots.map((l) => ({ id: l.id, number: l.number, buildingId: l.buildingId, regime: l.regime ?? null, sheet: l.sheet ?? null })))}>
            Exporter les fiches des biens
          </Button>
          {admin && (
            <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={() => (reset(), toast({ title: 'Configuration réinitialisée', description: 'Valeurs livrées avec LocMate' }))}>
              Réinitialiser
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
