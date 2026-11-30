import Link from "next/link";
import { ArrowLeft, Building2, Headset, Layers } from "lucide-react";
import { CustomPlanForm } from "@/components/plan/custom-plan-form";
import { requireMember } from "@/server/auth";

export const metadata = { title: "Plano sob medida" };

const points = [
  { icon: Layers, title: "Limites do seu tamanho", text: "Mais produtos, equipe e áreas de entrega que o Premium." },
  { icon: Building2, title: "Várias unidades", text: "Uma conversa para entender como sua operação funciona." },
  { icon: Headset, title: "Atendimento dedicado", text: "Ajuda na implantação e um contato direto com a equipe." },
];

/** Custom plan for large restaurants: the owner leaves the details and the Menzu team gets back. */
export default async function CustomPlanPage() {
  await requireMember(["OWNER"]);
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Link href="/painel/plano" className="inline-flex w-fit items-center gap-1.5 text-body-sm font-bold text-ink-muted hover-fine:text-ink">
      <ArrowLeft size={16} aria-hidden /> Voltar aos planos
    </Link>
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <section className="mz-enter flex flex-col gap-5 rounded-3xl bg-inverse p-6 text-white sm:p-8">
        <div>
          <p className="text-body-sm text-white/70">Para grandes restaurantes</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Sob medida.</h1>
          <p className="mt-1 text-white/80">Conte como é a sua operação e montamos o plano com você.</p>
        </div>
        <ul className="flex flex-col gap-4">
          {points.map(({ icon: Icon, title, text }) => <li key={title} className="flex gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10"><Icon size={18} aria-hidden /></span>
            <span><span className="block font-bold">{title}</span><span className="text-body-sm text-white/75">{text}</span></span>
          </li>)}
        </ul>
      </section>
      <section className="mz-enter rounded-3xl border border-line bg-surface p-6 sm:p-8" style={{ ["--i" as string]: 1 }}>
        <CustomPlanForm />
      </section>
    </div>
  </div>;
}
