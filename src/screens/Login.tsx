import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../store/store'
import { Button, Input, Symbol, Wordmark } from '../ui/kit'

export default function Login() {
  const login = useStore((s) => s.login)
  const setAuthView = useStore((s) => s.setAuthView)
  const [loading, setLoading] = useState(false)
  return (
    <div className="luminous relative flex min-h-full items-center justify-center overflow-hidden px-5 py-12">
      {/* Rayon de lumière, repris du logo */}
      <div className="pointer-events-none absolute top-[58%] left-1/2 h-[2px] w-[1100px] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#2e9bff]/40 to-transparent blur-[1px]" />
      <div className="pointer-events-none absolute top-[58%] left-1/2 h-40 w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2e9bff]/10 blur-3xl" />

      <button onClick={() => setAuthView('landing')} className="absolute top-5 left-5 z-10 flex items-center gap-1.5 rounded-full bg-white/70 px-3.5 py-2 text-[13.5px] font-semibold text-body backdrop-blur hover:text-ink">
        <ArrowLeft size={15} /> Retour à l’accueil
      </button>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} className="relative flex w-full max-w-[440px] flex-col items-center text-center">
        <div className="flex items-center gap-4"><Symbol size={84} /><Wordmark className="text-[52px]" /></div>
        <p className="mt-6 text-[17px] leading-relaxed text-body">
          La gestion locative <b className="font-semibold text-ink">enfin simple</b>.
          <br />
          <span className="text-muted">Pensée pour les agences de Monaco.</span>
        </p>

        <div className="glass mt-10 w-full rounded-[26px] p-7 text-left">
          <label className="mb-2 block text-[13px] font-semibold text-body">Votre adresse professionnelle</label>
          <Input defaultValue="camille.rinaldi@maison-albane.mc" />
          <Button
            variant="brand"
            size="lg"
            className="mt-4 w-full"
            loading={loading}
            iconRight={!loading && <ArrowRight size={17} />}
            onClick={() => {
              setLoading(true)
              setTimeout(login, 700)
            }}
          >
            Se connecter
          </Button>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[12.5px] text-faint">
            <Lock size={12} /> Connexion simulée · données de démonstration
          </p>
        </div>
        <button onClick={() => setAuthView('landing')} className="mt-6 text-[14px] font-medium text-muted hover:text-ink">
          Nouvelle agence ? <b className="text-brand">Découvrir les offres</b>
        </button>
        <p className="mt-8 text-[13px] text-faint">LocMate s’occupe du suivi. Vous gardez les décisions.</p>
      </motion.div>
    </div>
  )
}
