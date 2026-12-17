import { WorkspaceSidebarStorageMeter } from "./workspace-sidebar-storage-meter";
import { LanguageMenu } from "./language-menu";
import { SystemAnnouncementCenter } from "./system-announcement-center";
import { TopbarFeedbackButton } from "@/components/feedback/topbar-feedback-button";
import { useQuery } from "@tanstack/react-query";
import { getAnnouncementFeed } from "@/services/api/announcements";
import { Popover } from "antd";
import { Switch } from "@/components/ui/base/switch";
import { CircleUserRound, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AuthLoginLink } from "@/components/auth/auth-login-link";
import { AppChangelogButton } from "@/components/layout/app-changelog-modal";
import { WorkspaceAccountCard } from "./workspace-account-card";
import { UserAvatar } from "./user-avatar";
import { UserGroupAvatarRing } from "./user-group-badge";
import { openWorkspaceWallet } from "@/lib/workspace-wallet";
import { useThemeStore } from "@/stores/use-theme-store";
import { useUserStore } from "@/stores/use-user-store";
import { openSpaceDirectory } from "./team-space-directory";

/** 顶部与侧栏复用同一账户卡片；顶部额外保留版本和主题偏好。 */
export function WorkspaceAccountMenu({ showSpaceCredits = false, home = false }: { home?: boolean; showSpaceCredits?: boolean }) {
    const theme = useThemeStore((state) => state.theme);
    const setTheme = useThemeStore((state) => state.setTheme);
    const user = useUserStore((state) => state.user);
    const hydrated = useUserStore((state) => state.hydrated);
    const [menuOpen, setMenuOpen] = useState(false);
    const { t } = useTranslation();
    const feed = useQuery({ queryKey: ["system-announcements", user?.id], queryFn: getAnnouncementFeed, enabled: home && !!user && hydrated, staleTime: 60000, refetchInterval: 300000 });
    if (!hydrated) {
        return <span className="size-9 animate-pulse rounded-[var(--r-md)] bg-foreground/[.06]" aria-hidden />;
    }

    return user ? (
        <>
            <Popover
                trigger="click"
                forceRender={home}
                placement="bottomRight"
                align={{ overflow: { shiftX: true, shiftY: true } }}
                arrow={false}
                rootClassName="workspace-account-popover"
                open={menuOpen}
                onOpenChange={setMenuOpen}
                content={
                    <div className="workspace-topbar-account-menu">
                        <WorkspaceAccountCard
                            onNavigate={() => setMenuOpen(false)}
                            onWallet={() => {
                                setMenuOpen(false);
                                openWorkspaceWallet();
                            }}
                            onSpaceCredits={
                                showSpaceCredits
                                    ? () => {
                                          setMenuOpen(false);
                                          openSpaceDirectory();
                                      }
                                    : undefined
                            }
                        >
                            {home && (
                                <div className="studio-account-tools">
                                    <div className="app-user-workspace">
                                        <WorkspaceSidebarStorageMeter collapsed={false} />
                                    </div>
                                    <SystemAnnouncementCenter userId={user.id} className="studio-account-row" showLabel labelClassName="flex" autoOpen />
                                    <TopbarFeedbackButton showLabel />
                                    <LanguageMenu variant="menu" />
                                </div>
                            )}
                        </WorkspaceAccountCard>

                        <div className="workspace-topbar-account-section">
                            <AppChangelogButton
                                className="flex h-8 w-full items-center gap-2 rounded px-2 text-[var(--fs-label)] text-foreground/58 hover:bg-surface-hover hover:text-foreground [&_svg]:size-3.5"
                                showLabel
                                showVersion
                                versionClassName="ml-auto text-[var(--fs-micro)] tabular-nums text-foreground/32"
                            />
                        </div>

                        <div className="workspace-topbar-account-theme">
                            {theme === "dark" ? <Moon className="size-3.5 text-foreground/45" /> : <Sun className="size-3.5 text-foreground/45" />}
                            <span className="ml-2 flex-1 text-xs text-foreground/65">{t("shell.darkMode")}</span>
                            <Switch size="sm" checked={theme === "dark"} onChange={(checked) => setTheme(checked ? "dark" : "light")} aria-label={t("shell.darkMode")} />
                        </div>
                    </div>
                }
            >
                <button type="button" className="app-workspace-topbar-icon-button app-workspace-account-trigger" aria-label={t("shell.accountMenu")} title={user.displayName || user.username}>
                    {home && !!feed.data?.unreadCount && <i className="studio-unread" />}
                    <UserGroupAvatarRing>
                        <UserAvatar user={user} className="size-6" />
                    </UserGroupAvatarRing>
                </button>
            </Popover>
        </>
    ) : home ? (
        <AuthLoginLink className="studio-login" aria-label={t("shell.login")}>
            登录 / 注册
        </AuthLoginLink>
    ) : (
        <AuthLoginLink className="inline-flex items-center gap-2 px-2 text-xs text-foreground/55" aria-label={t("shell.login")} title={t("shell.login")}>
            <CircleUserRound className="size-5" />
            <span className="hidden sm:inline">{t("shell.guestShort")}</span>
        </AuthLoginLink>
    );
}
