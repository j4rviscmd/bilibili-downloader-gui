import { useSettings } from '@/features/settings'
import { ThemeOnboardingDialog } from '@/features/settings/ui/ThemeOnboardingDialog'
import { useUser } from '@/features/user'
import { Settings } from '@/shared/animate-ui/icons/settings'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  useSidebar,
} from '@/shared/animate-ui/radix/sidebar'
import { QueueBottomBar } from '@/shared/queue/ui/QueueBottomBar'
import AppBar from '@/shared/ui/AppBar/AppBar'
import { HistoryNavigation } from '@/shared/ui/AppBar/HistoryNavigation'
import { NavigationSidebarHeader } from '@/shared/ui/NavigationSidebar'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

/**
 * Props for PageLayoutShell component.
 */
export interface PageLayoutShellProps {
  /** Page content to render (directly in SidebarInset) */
  children: ReactNode
}

/**
 * Sidebar expand/collapse toggle rendered at the bottom of the sidebar
 * footer, below a divider (Google Cloud Console docs style).
 *
 * Why: the toggle used to live in the app bar next to the back/forward
 * navigation (issue #692), which made the three icon buttons easy to
 * mis-tap. Placing it inside the sidebar keeps the two controls apart.
 */
function SidebarToggleButton() {
  const { state, toggleSidebar } = useSidebar()
  const { t } = useTranslation()

  const isExpanded = state === 'expanded'
  const label = isExpanded
    ? t('nav.aria.closeSidebar') || 'Close sidebar'
    : t('nav.aria.openSidebar') || 'Open sidebar'
  const Icon = isExpanded ? ChevronsLeft : ChevronsRight

  return (
    <SidebarMenuButton
      onClick={toggleSidebar}
      tooltip={label}
      aria-label={label}
      // Why: structural hook for the local E2E that pins the dock-bar
      // geometry against this toggle; the suite must not depend on the
      // toggle's position among the sidebar footer buttons
      // (e2e-tests/local/parts-list.local.e2e.ts).
      data-testid="nav-sidebar-toggle"
    >
      <Icon className="size-4" />
      <span>{label}</span>
    </SidebarMenuButton>
  )
}

/**
 * Page layout shell component with sidebar and app bar.
 *
 * Provides the common layout structure including:
 * - Collapsible sidebar with navigation (incl. the settings page link)
 * - App bar with user info and theme toggle
 *
 * Children are rendered directly in the SidebarInset without any wrapper,
 * giving full control over the content layout to the parent.
 *
 * @example
 * ```tsx
 * <PageLayoutShell>
 *   <YourPageContent />
 * </PageLayoutShell>
 * ```
 */
export function PageLayoutShell({ children }: PageLayoutShellProps) {
  const { user } = useUser()
  const { settings, saveByForm } = useSettings()
  const theme = settings.theme ?? 'light'
  const setTheme = (t: 'light' | 'dark') => {
    saveByForm({ theme: t }, true)
  }
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <>
      <ThemeOnboardingDialog />
      {/*
        CONSTRAINT: Bound the app shell to viewport height so the flex chain
        (SidebarInset -> h-full wrappers -> flex-1 min-h-0 scroll regions)
        resolves to definite heights. The sidebar primitive defaults to
        `min-h-svh` (a floor, not a definite height); without this override,
        growing content makes the wrapper exceed 100svh and `#root`'s
        `overflow:hidden` (global.css) clips it, so page-level
        `overflow-y-auto` regions never trigger (issue #461).
      */}
      <SidebarProvider defaultOpen={true} className="h-svh min-h-0">
        <Sidebar collapsible="icon">
          {/* Why: the nav sits in SidebarContent so only the nav scrolls and
              the footer (Settings, collapse toggle) stays pinned (issue #979).
              The className overrides the overflow-hidden the vendored
              SidebarContent applies when icon-collapsed; cn() lets it win. */}
          <SidebarContent className="group-data-[collapsible=icon]:overflow-auto">
            <NavigationSidebarHeader />
          </SidebarContent>
          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={location.pathname === '/settings'}
                  tooltip={t('settings.title')}
                  onClick={() => navigate('/settings')}
                  aria-label={t('settings.title')}
                  data-testid="nav-settings"
                >
                  <Settings className="size-4" />
                  <span>{t('settings.title')}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            <SidebarSeparator className="mx-0 my-1" />
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarToggleButton />
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <div className="flex h-full w-full flex-col">
            {/* Why: a card surface, not the old bg-accent: most tweakcn dark
                presets pair a light --accent with mid-tone text tokens, which
                left AppBar text at ~1:1 contrast (issue #995). card-foreground
                is designed for the card surface, so the pair stays readable in
                every preset (asserted in
                scripts/generate-theme-presets.test.ts). */}
            <header className="bg-card text-card-foreground shadow-md">
              {/* Why: the header contents must ride the same centered rail
                  as PageTemplate.tsx / QueueBottomBar.tsx (max-w-[104rem],
                  issue #804 follow-up): with the AppBar's old narrower cap
                  its username and right-side controls drifted inside the
                  page content edges on wide windows. History nav sits at
                  the rail's left edge so all top chrome aligns with the
                  page rail below. */}
              <div className="mx-auto flex h-9 w-full max-w-[104rem]">
                <HistoryNavigation />
                <AppBar user={user} theme={theme} setTheme={setTheme} />
              </div>
            </header>
            {children}
            {/* Queue bottom bar (issue #691): common layout element, mounts
                after page content on every page and never unmounts. The
                flight layer renders the fly-to-bar thumbnails above it. */}
            <QueueBottomBar />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </>
  )
}
