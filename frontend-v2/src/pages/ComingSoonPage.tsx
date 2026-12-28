import { Wrench } from 'lucide-react'

interface ComingSoonPageProps {
  title: string
}

export function ComingSoonPage({ title }: ComingSoonPageProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
        <Wrench className="h-6 w-6" />
      </div>
      <h1 className="text-lg font-bold text-slate-900">{title}</h1>
      <p className="mt-1 max-w-md text-sm text-slate-500">
        Este módulo está na fila de migração incremental para o novo frontend React + Vite. Enquanto isso, continua disponível normalmente na versão atual.
      </p>
    </div>
  )
}
