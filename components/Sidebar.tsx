'use client';

import React from 'react';
import {
  FileText,
  History,
  Menu,
  Moon,
  PenLine,
  ScanSearch,
  Settings,
  SlidersHorizontal,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import type { NavSection } from '@/lib/types';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  diagnosisCount: number;
  styleCount: number;
  historyCount: number;
  mobileOpen: boolean;
  onSetMobileOpen: (open: boolean) => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'workbench', label: '工作台', icon: FileText },
  { id: 'diagnose', label: '文章诊断', icon: ScanSearch },
  { id: 'deep-polish', label: '深度润色', icon: SlidersHorizontal },
  { id: 'styles', label: '个人风格库', icon: UserCheck },
  { id: 'history', label: '历史记录', icon: History },
  { id: 'settings', label: '设置', icon: Settings },
];

export default function Sidebar({
  activeSection,
  onSelectSection,
  theme,
  onToggleTheme,
  diagnosisCount,
  styleCount,
  historyCount,
  mobileOpen,
  onSetMobileOpen,
}: SidebarProps) {
  const getCount = (id: NavSection): number | null => {
    if (id === 'diagnose' && diagnosisCount > 0) return diagnosisCount;
    if (id === 'styles' && styleCount > 0) return styleCount;
    if (id === 'history' && historyCount > 0) return historyCount;
    return null;
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between px-3 py-5">
      <div>
        <div className="flex items-center justify-between px-2.5 pb-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#3E6B53] text-[#F7F6F2]">
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4] whitespace-nowrap">
                HumanText
              </div>
              <div className="text-[11px] text-[#6B6E6A] dark:text-[#8E928E] whitespace-nowrap">
                人话实验室
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSetMobileOpen(false)}
            aria-label="关闭导航菜单"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#5C605C] hover:bg-[#E5E1D8] dark:text-[#A0A4A0] dark:hover:bg-[#262926] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="主导航" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const count = getCount(item.id);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onSetMobileOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13.5px] transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-[#E6EFEA] font-medium text-[#2A4D3A] dark:bg-[#233329] dark:text-[#98C8AC]'
                    : 'text-[#4B4E4B] hover:bg-[#E7E4DC]/70 hover:text-[#1E1F1E] dark:text-[#A5A9A5] dark:hover:bg-[#242624] dark:hover:text-[#EAE9E4]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-[#3E6B53] dark:text-[#7EB596]'
                        : 'text-[#757874] group-hover:text-[#3A3D3A] dark:text-[#7E827E] dark:group-hover:text-[#D5D7D2]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {count !== null && (
                  <span className="font-tabular text-[11px] text-[#757874] dark:text-[#8A8E8A]">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#E4E0D8] pt-4 pb-10 dark:border-[#2B2E2B]">
        <p className="px-2.5 text-[11px] leading-relaxed text-[#7B7F7B] dark:text-[#777B77]">
          保护原文思想，优化表达。不提供虚假 AI 概率检测。
        </p>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? '切换至深色模式' : '切换至浅色模式'}
          className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] text-[#4B4E4B] transition-colors duration-150 hover:bg-[#E7E4DC]/70 hover:text-[#1E1F1E] dark:text-[#A5A9A5] dark:hover:bg-[#242624] dark:hover:text-[#EAE9E4] whitespace-nowrap"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'light' ? (
              <Moon className="h-4 w-4 text-[#6B6E6A]" />
            ) : (
              <Sun className="h-4 w-4 text-[#A5A9A5]" />
            )}
            <span>{theme === 'light' ? '深色模式' : '浅色模式'}</span>
          </span>
          <span className="text-[11px] text-[#7B7F7B] dark:text-[#7D827D]">
            {theme === 'light' ? '米白' : '石墨'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header Trigger Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#E4E0D8] bg-[#F2F0EB] px-4 dark:border-[#2B2E2B] dark:bg-[#1C1E1C] lg:hidden">
        <button
          type="button"
          onClick={() => onSetMobileOpen(true)}
          aria-label="打开导航菜单"
          className="flex h-9 w-9 items-center justify-center rounded-md text-[#1E1F1E] hover:bg-[#E5E1D8] dark:text-[#EAE9E4] dark:hover:bg-[#262926]"
        >
          <Menu className="h-4 w-4" />
        </button>

        <span className="text-sm font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4] whitespace-nowrap">
          HumanText · 人话实验室
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? '切换至深色模式' : '切换至浅色模式'}
          className="flex h-9 w-9 items-center justify-center rounded-md text-[#4B4E4B] hover:bg-[#E5E1D8] dark:text-[#A5A9A5] dark:hover:bg-[#262926]"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      {/* Desktop Permanent Sidebar */}
      <aside className="hidden w-[224px] shrink-0 border-r border-[#E4E0D8] bg-[#F2F0EB] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] lg:block">
        {navContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="导航抽屉">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => onSetMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[250px] border-r border-[#E4E0D8] bg-[#F2F0EB] shadow-xl dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
