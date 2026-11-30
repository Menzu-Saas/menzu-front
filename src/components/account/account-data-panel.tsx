"use client";

import { useState, useTransition } from "react";
import { Download, MailX, Trash2 } from "lucide-react";
import { Button, Input, notify, Switch } from "@/components/ui";
import { deleteAccountAction, setMarketingEmailsAction } from "@/server/actions/account";

/** Self-service LGPD rights: download data, leave the e-mail list, delete the account. */
export function AccountDataPanel({ receivesNews, owned }: { receivesNews: boolean; owned: string[] }) {
  const [news, setNews] = useState(receivesNews);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function toggleNews(next: boolean) {
    setNews(next);
    startTransition(async () => {
      const res = await setMarketingEmailsAction(next);
      if (!res.ok) { setNews(!next); notify.error(res.error); return; }
      notify.success(next ? "Você voltou para a lista de novidades." : "Você saiu da lista de e-mails de novidades.");
    });
  }

  function remove() {
    setError("");
    startTransition(async () => {
      const res = await deleteAccountAction(confirm);
      if (res && !res.ok) setError(res.error);
    });
  }

  return <div className="flex flex-col gap-4">
    <section className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 text-subheading"><Download size={18} aria-hidden /> Baixar meus dados</h2>
      <p className="text-body-sm text-ink-muted">Um arquivo com sua conta, pedidos feitos com ela, endereços salvos, equipes e o final do CPF guardado.</p>
      <a href="/conta/dados/exportar" download className="mz-press inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-ink px-4 font-bold text-white">Baixar arquivo</a>
    </section>

    <section className="flex items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-5">
      <div>
        <h2 className="flex items-center gap-2 text-subheading"><MailX size={18} aria-hidden /> E-mails de novidades</h2>
        <p className="text-body-sm text-ink-muted">E-mails de senha, pedidos e assinatura continuam chegando.</p>
      </div>
      <Switch aria-label="Receber e-mails de novidades" checked={news} disabled={pending} onCheckedChange={toggleNews} />
    </section>

    <section className="flex flex-col gap-3 rounded-3xl border border-danger/30 bg-surface p-5">
      <h2 className="flex items-center gap-2 text-subheading text-danger"><Trash2 size={18} aria-hidden /> Excluir minha conta</h2>
      {owned.length > 0
        ? <p className="text-body-sm text-ink-muted">Você é dono de {owned.join(", ")}. Exclua o restaurante em Configurações antes de excluir a conta.</p>
        : <>
          <p className="text-body-sm text-ink-muted">Apaga sua conta, endereços e CPF guardado. Os pedidos continuam com os restaurantes (obrigação fiscal), sem ligação com você. Não dá para desfazer.</p>
          <label htmlFor="confirm-delete" className="text-body-sm font-bold">Digite EXCLUIR para confirmar</label>
          <div className="flex flex-wrap gap-2">
            <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" wrapperClassName="max-w-56" />
            <Button variant="danger" loading={pending} disabled={confirm.trim().toUpperCase() !== "EXCLUIR"} onClick={remove}>Excluir conta</Button>
          </div>
          {error && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{error}</p>}
        </>}
    </section>
  </div>;
}
