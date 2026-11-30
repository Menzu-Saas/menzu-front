import type { ReactNode } from "react";

/** Re-mounts on every panel navigation: each page enters with a short fade and rise (reduced motion: fade only). */
export default function PainelTemplate({ children }: { children: ReactNode }) {
  return <div className="mz-page-enter flex min-w-0 flex-1 flex-col">{children}</div>;
}
