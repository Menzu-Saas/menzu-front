import { describe, expect, it } from "vitest";
import { filterSpots, serviceFee, spotState, type SalonSpot } from "@/lib/salon";

const spot = (number: number, status?: "open" | "closing"): SalonSpot => ({
  id: String(number), number, label: `Mesa ${number}`,
  check: status ? { id: "c" + number, status, opened_at: "", subtotal_cents: 1000, orders: [] } : null,
});

describe("salão", () => {
  it("estado da mesa: livre, ocupada ou fechando conta", () => {
    expect(spotState(spot(1))).toBe("free");
    expect(spotState(spot(2, "open"))).toBe("busy");
    expect(spotState(spot(3, "closing"))).toBe("closing");
  });

  it("taxa de serviço igual à do banco (10% de R$ 89,80 = R$ 8,98) e só quando ligada", () => {
    expect(serviceFee(8980, { enabled: true, bps: 1000 }, true)).toBe(898);
    expect(serviceFee(8980, { enabled: true, bps: 1000 }, false)).toBe(0);
    expect(serviceFee(8980, { enabled: false, bps: 1000 }, true)).toBe(0);
  });

  it("filtra por número e estado", () => {
    const all = [spot(1), spot(2, "open"), spot(12, "closing")];
    expect(filterSpots(all, "12", "all").map((s) => s.number)).toEqual([12]);
    expect(filterSpots(all, "", "free").map((s) => s.number)).toEqual([1]);
  });
});
