import { motion } from 'motion/react'
import { ArrowRight, Lock } from 'lucide-react'
import { useState } from 'react'
import { useStore } from '../store/store'
import { Button, Input, Symbol, Wordmark } from '../ui/kit'

export default function Login() {
  const login = useStore((s) => s.login)
  const [loading, setLoading] = useState(false)
  return (
    <div className="luminous lp-login relative flex min-h-full items-center justify-center overflow-hidden px-5 py-12">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} className="relative flex w-full max-w-[440px] flex-col items-center text-center">
        <div className="flex items-center gap-4"><Symbol size={84} /><Wordmark className="text-[52px]" /></div>
        <p className="lp-tag mt-6">
          La gestion locative <b>enfin simple</b>.
          <br />
          <span>Pensée pour les agences de Monaco.</span>
        </p>

        <div className="glass mt-10 w-full rounded-[28px] p-7 text-left">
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
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[13px] text-faint">
            <Lock size={12} /> Connexion simulée · données de démonstration
          </p>
        </div>
        <p className="lp-onsky mt-6 text-[14px]">Première connexion : la reprise de vos données démarre juste après.</p>
        <p className="lp-onsky mt-8 text-[13px]">LocMate s’occupe du suivi. Vous gardez les décisions.</p>
      </motion.div>
    </div>
  )
}
