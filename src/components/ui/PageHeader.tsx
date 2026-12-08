import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-6 border-b border-slate-300">
      <div className="min-w-0">
        <h1 className="text-xl font-bold text-slate-900 break-words">{title}</h1>
        {description && (
          <p className="text-sm text-slate-600 mt-1 break-words">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
