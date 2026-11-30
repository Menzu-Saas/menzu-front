/** What each plan offers, built from the database so the page and the limits never disagree. */

export type PlanRow = { id: string; slug: string; name: string; description: string | null; price_monthly_cents: number; sort_order: number };
export type PlanFeatureRow = { plan_id: string; feature_key: string; enabled: boolean; limit_value: number | null };

/** Limits, in the order they are shown. */
export const LIMIT_LABELS: Record<string, string> = {
  "limit.products": "Produtos",
  "limit.categories": "Categorias",
  "limit.users": "Usuários da equipe",
  "limit.coupons_active": "Cupons ativos",
  "limit.delivery_zones": "Áreas de entrega",
  "limit.orders_month": "Pedidos por mês",
};

/**
 * Features that exist in the product and are worth selling, in the order they are shown. A feature missing
 * here (loyalty, multi-unit, advanced WhatsApp...) is never advertised, even if a plan row enables it.
 */
const FEATURE_LABELS: [key: string, label: string][] = [
  ["branding.colors", "Cor da loja"],
  ["reports.period", "Relatórios mais detalhados"],
  ["customers.history", "Histórico de clientes"],
  ["coupons.advanced", "Cupons avançados"],
  ["orders.auto_accept", "Aceite automático"],
  ["branding.full", "Personalização completa"],
  ["print.auto", "Impressão automática"],
];

export type PlanCard = {
  id: string; slug: string; name: string; description: string | null; priceCents: number;
  inherits: string | null; lines: string[]; limits: Record<string, number | null>; features: string[];
};

const limitText = (v: number | null) => (v === null ? "ilimitado" : String(v));

export function buildPlanCatalog(plans: PlanRow[], rows: PlanFeatureRow[]): PlanCard[] {
  const sorted = [...plans].sort((a, b) => a.sort_order - b.sort_order);
  let previous: PlanCard | null = null;
  return sorted.map((plan) => {
    const mine = rows.filter((r) => r.plan_id === plan.id && r.enabled);
    const limits: Record<string, number | null> = {};
    for (const key of Object.keys(LIMIT_LABELS)) {
      const row = mine.find((r) => r.feature_key === key);
      if (row) limits[key] = row.limit_value;
    }
    const features = FEATURE_LABELS.filter(([key]) => mine.some((r) => r.feature_key === key)).map(([, label]) => label);
    const fresh = previous ? features.filter((label) => !previous!.features.includes(label)) : features;
    const lines = [
      ...Object.entries(limits).map(([key, v]) => `${LIMIT_LABELS[key]}: ${limitText(v)}`),
      ...fresh,
    ];
    const card: PlanCard = {
      id: plan.id, slug: plan.slug, name: plan.name, description: plan.description, priceCents: plan.price_monthly_cents,
      inherits: previous?.name ?? null, lines, limits, features,
    };
    previous = card;
    return card;
  });
}

/** What the next plan adds over the current one (bigger limits first, then new features). */
export function upgradeGains(current: PlanCard, next: PlanCard): string[] {
  const limits = Object.keys(LIMIT_LABELS).flatMap((key) => {
    const a = current.limits[key];
    const b = next.limits[key];
    if (a === undefined || b === undefined || a === b) return [];
    if (a === null) return [];
    return [`${LIMIT_LABELS[key]}: ${a} → ${limitText(b)}`];
  });
  return [...limits, ...next.features.filter((label) => !current.features.includes(label))];
}

export type UsageRow = { key: string; label: string; used: number; limit: number | null; ratio: number; near: boolean };

/** Usage of the current plan's limits (`near` when 80% or more is used). */
export function usageRows(
  features: Record<string, { enabled?: boolean; limit?: number | null }> | undefined,
  usage: Record<string, number> | undefined,
): UsageRow[] {
  return Object.keys(LIMIT_LABELS).flatMap((key) => {
    const feature = features?.[key];
    if (!feature?.enabled) return [];
    const used = Number(usage?.[key] ?? 0);
    const limit = feature.limit ?? null;
    const ratio = limit ? Math.min(1, Math.round((used / limit) * 100) / 100) : 0;
    return [{ key, label: LIMIT_LABELS[key]!, used, limit, ratio, near: limit !== null && ratio >= 0.8 }];
  });
}
