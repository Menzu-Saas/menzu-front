import { describe, expect, it } from "vitest";
import { formatPickupCode, parsePickupCode, pickupQrPayload, splitPickupBoard, type PickupBoardOrder } from "@/lib/pickup";

describe("código de retirada", () => {
  it("o QR leva só o código", () => {
    expect(pickupQrPayload("AB2CDE")).toBe("MENZU:AB2CDE");
  });

  it("aceita o QR lido ou o código digitado de qualquer jeito", () => {
    expect(parsePickupCode("MENZU:AB2CDE")).toBe("AB2CDE");
    expect(parsePickupCode(" ab2-cde ")).toBe("AB2CDE");
    expect(parsePickupCode("ab2 cde")).toBe("AB2CDE");
  });

  it("recusa o que não pode ser código (letras parecidas com números ficam de fora)", () => {
    expect(parsePickupCode("AB0CDE")).toBeNull();
    expect(parsePickupCode("ABC")).toBeNull();
    expect(parsePickupCode("https://site-malicioso.com")).toBeNull();
  });

  it("formata para ler em voz alta", () => {
    expect(formatPickupCode("AB2CDE")).toBe("AB2 CDE");
  });

  it("separa em preparo, prontos e entregues há pouco", () => {
    const o = (id: string, status: PickupBoardOrder["status"], delivered_at: string | null = null): PickupBoardOrder =>
      ({ id, number: 1, status, customer: "Ana", created_at: "", ready_at: null, delivered_at, verified_at: null, items: [] });
    const board = splitPickupBoard([o("1", "PENDING"), o("2", "PREPARING"), o("3", "READY"), o("4", "DELIVERED", "2026-11-30T10:00:00Z"), o("5", "DELIVERED", "2026-11-30T11:00:00Z")]);
    expect(board.preparing.map((x) => x.id)).toEqual(["1", "2"]);
    expect(board.ready.map((x) => x.id)).toEqual(["3"]);
    expect(board.done.map((x) => x.id)).toEqual(["5", "4"]);
  });
});
