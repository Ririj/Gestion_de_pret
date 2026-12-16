import { CircleAlert, CircleCheck, Info } from "lucide-react";

const TONS = { erreur: ["bg-alerte-pale text-alerte", CircleAlert], succes: ["bg-menthe text-foret", CircleCheck], info: ["bg-or-pale text-encre", Info] } as const;

export function Bandeau({ ton = "info", children }: { ton?: keyof typeof TONS; children: React.ReactNode }) {
  const [classes, Icone] = TONS[ton];
  return <div role={ton === "erreur" ? "alert" : "status"} className={`flex gap-3 rounded-lg p-4 font-semibold ${classes}`}><Icone className="mt-0.5 size-5 shrink-0" aria-hidden /><div>{children}</div></div>;
}
