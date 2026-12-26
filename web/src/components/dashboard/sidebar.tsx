"use client"

import { useTranslation } from "@/lib/i18n/use-language"
import { DashboardNavigation } from "./dashboard-navigation"

export function DashboardSidebar(_props: { user: unknown; profile: unknown }) {
  const { t } = useTranslation()
  return (
    <aside className="flex min-h-0 w-full flex-col border-e border-sidebar-border bg-sidebar">
      <div className="flex min-h-16 items-center gap-3 border-b border-sidebar-border px-6">
        <img src="/favicon.svg" width="36" height="36" alt="" />
        <div className="flex flex-col">
          <span className="text-sm font-semibold">{t("branding.name")}</span>
          <span className="text-xs text-muted-foreground">{t("branding.tagline")}</span>
        </div>
      </div>
      <DashboardNavigation />
    </aside>
  )
}
