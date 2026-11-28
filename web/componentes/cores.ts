import { regiao } from "@/lib/formato";

const CORES: Record<string, string> = {
  Norte: "var(--norte)",
  Nordeste: "var(--nordeste)",
  "Centro-Oeste": "var(--centro-oeste)",
  Sudeste: "var(--sudeste)",
  Sul: "var(--sul)",
};

/** A cor da faixa da ficha vem da região do estado, nunca do partido. */
export function corDaRegiao(uf: string | null): string {
  return CORES[regiao(uf)] ?? "var(--linha)";
}

export const REGIOES = Object.keys(CORES).map((nome) => ({ nome, cor: CORES[nome] }));
