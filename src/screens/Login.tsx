import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, MailCheck } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { MVP } from '../lib/edition'
import { useStore } from '../store/store'
import { Button, Mate, Symbol, Wordmark, cn, type MateMood } from '../ui/kit'

/**
 * Connexion et création de compte, « Grand ciel » : le ciel de LocMate à gauche (le nuage, une phrase),
 * la saisie à droite. Maquette : aucun compte n'est vérifié ni créé pour de vrai, aucun e-mail ne part.
 * « Passer la connexion » est une aide de démonstration, hors du produit.
 */
type View = 'login' | 'signup' | 'verify' | 'forgot' | 'sent'
const SKY: Record<View, { mood: MateMood; title: ReactNode; sub: string }> = {
  login: { mood: 'content', title: <>Bienvenue<br />chez vous.</>, sub: 'Vos biens, vos loyers, vos propriétaires. Tout est là où vous l’avez laissé.' },
  signup: { mood: 'clin', title: <>On s’installe&nbsp;?</>, sub: 'Créez votre espace : je range votre portefeuille, vous gardez les décisions.' },
  verify: { mood: 'clin', title: <>Un dernier clic.</>, sub: 'Confirmez votre e-mail, et je commence à installer votre agence.' },
  forgot: { mood: 'regarde', title: <>Ça arrive.</>, sub: 'Je vous envoie un lien pour choisir un nouveau mot de passe.' },
  sent: { mood: 'content', title: <>C’est envoyé.</>, sub: 'Regardez dans vos e-mails : le lien vous attend.' },
}
const DEMO = { mail: 'camille.rinaldi@maison-albane.mc', pass: 'locmate-demo' }
const okMail = (m: string) => /^\S+@\S+\.\S+$/.test(m.trim())

export default function Login() {
  const login = useStore((s) => s.login)
  const startSignup = useStore((s) => s.startSignup)
  const agency = useStore((s) => s.agency.name)
  const lots = useStore((s) => s.lots.length)
  const owners = useStore((s) => s.owners.length)
  const [view, setView] = useState<View>('login')
  const [error, setError] = useState('')
  // Démo en direct (édition MVP) : identifiants déjà saisis. Maquette : champs vides, « Remplir cet écran » les saisit
  const [mail, setMail] = useState(MVP ? DEMO.mail : '')
  const [pass, setPass] = useState(MVP ? DEMO.pass : '')
  const [show, setShow] = useState(false)
  const [keep, setKeep] = useState(true)
  const [su, setSu] = useState({ first: '', last: '', agency: '', mail: '', pass: '', ok: false })
  // Ouverture : le ciel prend tout l'écran, puis l'espace s'ouvre
  const [opening, setOpening] = useState<null | 'login' | 'signup'>(null)
  useEffect(() => {
    if (!opening) return
    const t = setTimeout(() => (opening === 'signup' ? startSignup({ name: su.agency.trim(), legal: su.agency.trim() }, { name: `${su.first.trim()} ${su.last.trim()}`, email: su.mail.trim() }) : login()), 1500)
    return () => clearTimeout(t)
  }, [opening]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = (v: View) => (setError(''), setView(v))
  const submitLogin = () => {
    if (!okMail(mail) || !pass) return setError(!okMail(mail) ? 'Indiquez votre e-mail professionnel.' : 'Indiquez votre mot de passe.')
    setOpening('login')
  }
  const strength = Math.min(4, Math.floor(su.pass.length / 3))
  const suMissing = !su.first.trim() || !su.last.trim() || !su.agency.trim() ? 'Indiquez votre prénom, votre nom et le nom de votre agence.' : !okMail(su.mail) ? 'Indiquez votre e-mail professionnel.' : su.pass.length < 12 ? 'Choisissez un mot de passe d’au moins 12 caractères.' : !su.ok ? 'Acceptez les conditions pour créer votre compte.' : ''
  const submitSignup = () => (suMissing ? setError(suMissing) : go('verify'))
  const [flash, setFlash] = useState(false)
  const fill = () => (setFlash(true), setTimeout(() => setFlash(false), 1100), setError(''), view === 'signup' ? setSu({ first: 'Camille', last: 'Rinaldi', agency: 'Maison Albane', mail: DEMO.mail, pass: 'locmate-demo-2026', ok: true }) : (setMail(DEMO.mail), setPass(DEMO.pass)))

  if (opening)
    return (
      <div className="luminous lp-login flex min-h-full flex-col items-center justify-center px-6 text-center" data-testid="auth-open">
        <span className="onb-hop inline-block"><Mate width={230} mood="concentre" /></span>
        <h1 className="onb-in mt-9 !block !text-[52px] !leading-[0.98] lg:!text-[84px]">{opening === 'signup' ? <>Je prépare<br />{su.agency.trim()}.</> : <>J’ouvre<br />{agency}.</>}</h1>
        <div className="mt-9 h-1.5 w-[320px] max-w-full overflow-hidden rounded-full bg-white/50"><div className="auth-load h-full rounded-full bg-ink" /></div>
        <p className="!mt-5 !text-[18px]">{opening === 'signup' ? 'Votre espace est presque prêt.' : `${lots} biens · ${owners} propriétaires`}</p>
        <style>{'.auth-load{width:8%;animation:authload 1.5s cubic-bezier(.2,.8,.2,1) forwards}@keyframes authload{to{width:100%}}'}</style>
      </div>
    )

  const k = SKY[view]
  const signup = view === 'signup'
  const swap = (view === 'login' || signup) && (
    <p className="text-[14.5px] text-muted">
      {signup ? 'Déjà un compte ?' : 'Pas encore de compte ?'}{' '}
      <button onClick={() => go(signup ? 'login' : 'signup')} className="font-semibold text-brand" data-testid="auth-swap">{signup ? 'Se connecter' : 'Créer un compte'}</button>
    </p>
  )
  return (
    <div className="grid min-h-full grid-cols-1 bg-white lg:grid-cols-[1.25fr_1fr]" data-testid="auth">
      <div className="luminous lp-login relative flex min-h-full flex-col justify-between gap-8 overflow-hidden p-7 max-lg:!min-h-0 lg:p-14">
        <span className="h-6 max-lg:hidden" aria-hidden="true" />
        <div className="relative">
          <span key={`${view}-${error ? 1 : 0}`} className="onb-hop inline-block"><Mate width={200} mood={error ? 'surpris' : k.mood} className="max-lg:!h-[66px] max-lg:!w-[110px]" /></span>
          <h1 key={`t-${view}`} className="onb-in mt-8 !block !text-[44px] !leading-[0.98] max-lg:mt-4 lg:!text-[84px] lg:!leading-[0.96]">{k.title}</h1>
          <p key={`s-${view}`} style={{ animationDelay: '0.08s' }} className="onb-in !mt-6 max-w-[520px] !text-[21px] max-lg:hidden">{k.sub}</p>
          {signup && (
            <ol className="mt-9 flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] font-semibold text-ink max-lg:hidden">
              {['Votre agence', 'Votre portefeuille', 'Vos finances'].map((t, x) => (
                <li key={t} className="flex items-center gap-2.5">
                  {x > 0 && <span className="h-px w-6 bg-ink/35" />}
                  <span className="num flex h-7 w-7 items-center justify-center rounded-full bg-white text-[13px] font-bold">{x + 1}</span>{t}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="num relative text-[13px] font-semibold tracking-[0.04em] text-ink/70 max-lg:hidden">MONACO · 43,7384° N · 7,4246° E</div>
      </div>

      <div className="flex flex-col px-7 py-8 max-lg:-mt-6 max-lg:rounded-t-[30px] max-lg:bg-white lg:px-16 lg:py-12">
        <div className="min-h-[22px] self-end max-lg:hidden">{swap}</div>
        <div className="my-auto flex w-full justify-center py-6">
          <form key={view} className={cn('onb-in w-full max-w-[420px]', flash && 'onb-filled')} onSubmit={(ev) => (ev.preventDefault(), view === 'login' ? submitLogin() : signup ? submitSignup() : view === 'forgot' ? (okMail(mail) ? go('sent') : setError('Indiquez l’e-mail de votre compte.')) : undefined)}>
            {view === 'forgot' && <button type="button" onClick={() => go('login')} className="mb-5 flex items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-ink"><ArrowLeft size={15} /> Retour à la connexion</button>}
            {view === 'sent' || view === 'verify' ? (
              <>
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-frost text-brand"><MailCheck size={25} /></span>
                <h2 className="mt-6 text-[34px] leading-[1.08] font-bold tracking-[-0.035em]">{view === 'sent' ? 'Consultez vos e-mails.' : 'Confirmez votre e-mail.'}</h2>
                <p className="mt-3 text-[16px] leading-relaxed text-muted">
                  {view === 'sent' ? 'Si un compte existe pour ' : 'Nous avons envoyé un lien à '}
                  <b className="font-semibold text-ink">{view === 'sent' ? mail : su.mail}</b>
                  {view === 'sent' ? ', un lien vient de lui être envoyé.' : '. Un clic dessus, et votre installation commence.'}
                </p>
                {view === 'verify' ? (
                  <>
                    <Button type="button" variant="brand" size="lg" className="mt-7 h-[52px] w-full text-[16px]" iconRight={<ArrowRight size={17} />} onClick={() => setOpening('signup')} data-testid="auth-confirm">J’ai confirmé mon e-mail</Button>
                    <p className="mt-3 text-center text-[13px] text-faint">Démonstration : aucun e-mail n’est envoyé, ce bouton remplace le clic sur le lien.</p>
                    <button type="button" onClick={() => go('signup')} className="mt-3 w-full text-center text-[14px] font-semibold text-muted hover:text-ink">Modifier mon adresse e-mail</button>
                  </>
                ) : (
                  <Button type="button" size="lg" className="mt-7 h-[52px] w-full text-[16px]" onClick={() => go('login')}>Retour à la connexion</Button>
                )}
              </>
            ) : (
              <>
                <h2 className="text-[34px] leading-[1.08] font-bold tracking-[-0.035em]">{signup ? 'Créez votre espace.' : view === 'forgot' ? 'Mot de passe oublié ?' : 'Connexion.'}</h2>
                <p className="mt-2 text-[16px] text-muted">{signup ? 'Deux minutes, puis LocMate vous guide.' : view === 'forgot' ? 'Indiquez l’e-mail de votre compte.' : 'Entrez dans l’espace de votre agence.'}</p>
                {error && <div className="onb-in mt-5 rounded-xl bg-crit-bg px-4 py-3 text-[14px] font-semibold text-crit" role="alert" data-testid="auth-error">{error}</div>}
                <div className="mt-6 grid gap-4">
                  {signup && (
                    <div className="grid grid-cols-2 gap-3">
                      <F label="Prénom" value={su.first} onChange={(v) => setSu({ ...su, first: v })} autoComplete="given-name" />
                      <F label="Nom" value={su.last} onChange={(v) => setSu({ ...su, last: v })} autoComplete="family-name" />
                    </div>
                  )}
                  {signup && <F label="Nom de votre agence" value={su.agency} onChange={(v) => setSu({ ...su, agency: v })} autoComplete="organization" />}
                  <F label="E-mail professionnel" type="email" value={signup ? su.mail : mail} onChange={(v) => (signup ? setSu({ ...su, mail: v }) : setMail(v))} autoComplete="email" />
                  {view !== 'forgot' && (
                    <F
                      label="Mot de passe"
                      type={show ? 'text' : 'password'}
                      value={signup ? su.pass : pass}
                      onChange={(v) => (signup ? setSu({ ...su, pass: v }) : setPass(v))}
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      aside={!signup && <button type="button" onClick={() => go('forgot')} className="text-[13px] font-semibold text-brand">Mot de passe oublié ?</button>}
                      end={<button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-faint hover:text-ink">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
                    />
                  )}
                </div>
                {signup && (
                  <div className="mt-2.5 flex items-center gap-2 text-[12.5px] text-muted">
                    <span className="flex gap-1">{[0, 1, 2, 3].map((x) => <span key={x} className={cn('h-1 w-7 rounded-full', x < strength ? (strength >= 4 ? 'bg-ok' : 'bg-warn') : 'bg-line')} />)}</span>
                    {su.pass.length >= 12 ? 'Mot de passe solide' : '12 caractères minimum'}
                  </div>
                )}
                {view !== 'forgot' && (
                  <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13.5px] leading-snug text-body">
                    <input type="checkbox" className="peer sr-only" checked={signup ? su.ok : keep} onChange={(ev) => (signup ? setSu({ ...su, ok: ev.target.checked }) : setKeep(ev.target.checked))} data-testid="auth-check" />
                    <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] border-[#b4bfd1] text-transparent peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-ink"><Check size={13} strokeWidth={3.2} className="onb-pop" /></span>
                    {signup ? <span>J’accepte les <u className="font-semibold text-ink decoration-[#b9c3d6] underline-offset-4">Conditions générales</u> et la <u className="font-semibold text-ink decoration-[#b9c3d6] underline-offset-4">Politique de confidentialité</u>.</span> : 'Rester connecté sur cet appareil'}
                  </label>
                )}
                <Button type="submit" variant="brand" size="lg" className="mt-6 h-[52px] w-full text-[16px]" iconRight={<ArrowRight size={17} />} data-testid="auth-submit">{signup ? 'Créer mon compte' : view === 'forgot' ? 'Recevoir le lien' : 'Se connecter'}</Button>
              </>
            )}
            <div className="mt-6 text-center lg:hidden">{swap}</div>
          </form>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 text-[13px]" data-testid="auth-demo">
          <span className="rounded-full bg-mist px-3 py-1.5 font-semibold text-body">Démonstration</span>
          {(view === 'login' || signup || view === 'forgot') && <button onClick={fill} className="rounded-full border border-line bg-white px-3.5 py-1.5 font-semibold text-brand hover:bg-frost" data-testid="auth-fill">Remplir cet écran</button>}
          <button onClick={login} className="rounded-full bg-navy px-3.5 py-1.5 font-semibold text-white hover:bg-navy-2" data-testid="auth-skip">Passer la connexion</button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-5 text-[13px] font-medium text-muted">
          <span>© 2026 LocMate · Monaco</span><span>Mentions légales</span><span>Confidentialité</span><span>Conditions générales</span><span>Aide</span>
        </div>
      </div>
    </div>
  )
}

function F({ label, value, onChange, type = 'text', autoComplete, aside, end }: { label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string; aside?: ReactNode; end?: ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 flex items-center justify-between text-[13.5px] font-semibold text-ink"><span>{label}</span>{aside}</span>
      <span className="relative block">
        <input aria-label={label} type={type} value={value} autoComplete={autoComplete} onChange={(ev) => onChange(ev.target.value)} className={cn('h-[52px] w-full rounded-[14px] border-[1.5px] border-[#cfd7e4] bg-white px-4 text-[16px] transition outline-none hover:border-[#aab5c8] focus:border-brand focus:ring-4 focus:ring-brand/15', end && 'pr-12')} />
        {end}
      </span>
    </div>
  )
}
