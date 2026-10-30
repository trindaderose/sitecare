"use client";

import { useEffect, useState } from "react";
import type { CheckHistory } from "@/lib/d1";
import { VulnerabilityHistoryChart } from "@/components/vulnerability-history-chart";

type ResponseBody = {
  status?: "ready" | "unconfigured";
  history?: CheckHistory[];
  message?: string;
  error?: string;
};

export function RepositoryHistory({ repository, revision = 0 }: { repository: string; revision?: number }) {
  const [history, setHistory] = useState<CheckHistory[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "unconfigured" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Ignore stale results on unmount/revision change. Do not abort the request:
    // React Strict Mode/Fast Refresh cleanups can surface abort errors in Next dev.
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(
          "/api/github/history?repository=" + encodeURIComponent(repository),
          { cache: "no-store" },
        );
        const body = (await response.json()) as ResponseBody;
        if (!response.ok) throw new Error(body.error ?? "Falha ao buscar histórico.");
        if (!active) return;
        setHistory(body.history ?? []);
        setState(body.status === "unconfigured" ? "unconfigured" : "ready");
        setMessage(body.message ?? "");
      } catch (error) {
        if (!active) return;
        setState("error");
        setMessage(error instanceof Error ? error.message : "Falha ao buscar histórico.");
      }
    };
    void load();
    return () => { active = false; };
  }, [repository, revision]);

  return (
    <section className="space-y-4 rounded-xl border border-(--sc-border) p-3">
      <h3 className="text-xs font-semibold">Histórico de segurança</h3>
      {state === "loading" && <p className="text-xs text-(--sc-muted)">Carregando histórico...</p>}
      {state === "unconfigured" && <p className="text-xs text-(--sc-muted)">{message}</p>}
      {state === "error" && <p role="alert" className="text-xs text-(--sc-danger)">{message}</p>}
      {state === "ready" && history.length === 0 && (
        <p className="text-xs text-(--sc-muted)">Ainda não há verificações salvas para este repositório.</p>
      )}
      {state === "ready" && history.length > 0 && (
        <>
          <VulnerabilityHistoryChart history={history} />
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead><tr>
                <th className="py-2 pr-3">Verificação</th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2 pr-3">Alertas</th>
                <th className="py-2">Build</th>
              </tr></thead>
              <tbody>
                {history.map((check) => (
                  <tr key={check.id} className="border-t border-(--sc-border)">
                    <td className="py-2 pr-3">{new Date(check.checkedAt).toLocaleString("pt-BR")}</td>
                    <td className="py-2 pr-3">{check.score ?? "N/D"}{check.isPartial ? "*" : ""}</td>
                    <td className="py-2 pr-3">{check.alerts ?? "N/D"}{check.isPartial ? "+" : ""}</td>
                    <td className="py-2">{check.workflowState}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-(--sc-muted)">* Estimativa parcial. + Contagem mínima de alertas.</p>
        </>
      )}
    </section>
  );
}
