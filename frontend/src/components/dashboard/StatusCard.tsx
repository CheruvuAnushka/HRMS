import React from 'react';
import { Clock } from 'lucide-react';

export type SubLink = {
  label: string;
  count: number | string;
  color: "red" | "yellow" | "green" | "blue" | "gray" | "purple" | "indigo";
  onClick?: () => void;
  details?: SubLink[];
};

export type SplitData = {
  label: string;
  count: number;
  total: number;
  subLinks?: SubLink[];
};

export type StatusCardProps = {
  title: string;
  count?: number | string;
  total?: number | string;
  color?: "yellow" | "green" | "red" | "blue" | "purple" | "indigo";
  onClick?: () => void;
  icon?: React.ElementType;
  subLinks?: SubLink[];
  subGroups?: { title: string; links: SubLink[] }[];
  splitMode?: boolean;
  leftData?: SplitData;
  rightData?: SplitData;
  className?: string;
  gridMode?: boolean;
  headerRight?: React.ReactNode;
};

const colorMap = {
  yellow: { text: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-500/10" },
  green: { text: "text-green-600 dark:text-green-400", bg: "bg-green-500/10" },
  red: { text: "text-red-600 dark:text-red-400", bg: "bg-red-500/10" },
  blue: { text: "text-blue-600 dark:text-blue-400", bg: "bg-blue-500/10" },
  purple: { text: "text-purple-600 dark:text-purple-400", bg: "bg-purple-500/10" },
  indigo: { text: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/10" },
};

const subLinkColorMap: Record<string, { dot: string; text: string; hover: string }> = {
  red: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400", hover: "hover:bg-red-500/10" },
  yellow: { dot: "bg-yellow-500", text: "text-yellow-600 dark:text-yellow-400", hover: "hover:bg-yellow-500/10" },
  green: { dot: "bg-green-500", text: "text-green-600 dark:text-green-400", hover: "hover:bg-green-500/10" },
  blue: { dot: "bg-blue-500", text: "text-blue-600 dark:text-blue-400", hover: "hover:bg-blue-500/10" },
  purple: { dot: "bg-purple-500", text: "text-purple-600 dark:text-purple-400", hover: "hover:bg-purple-500/10" },
  indigo: { dot: "bg-indigo-500", text: "text-indigo-600 dark:text-indigo-400", hover: "hover:bg-indigo-500/10" },
  gray: { dot: "bg-gray-400 dark:bg-gray-500", text: "text-text-secondary", hover: "hover:bg-surface-hover" },
};

const StatusCard = ({
  title, count, total, color = "blue", onClick, icon, subLinks, subGroups, splitMode, leftData, rightData, className = "", gridMode = false, headerRight
}: StatusCardProps) => {
  const styles = colorMap[color];
  const Icon = icon ?? Clock;

  const renderSubLinks = (links?: SubLink[]) => {
    if (!links || links.length === 0) return null;
    return (
      <div className={`mt-3 pt-3 border-t border-border ${gridMode ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2" : "space-y-1"}`}>
        {links.map((link, idx) => {
          const linkStyles = subLinkColorMap[link.color] || subLinkColorMap.gray;
          return (
            <div key={idx} className="w-full">
              <button
                onClick={(e) => { e.stopPropagation(); link.onClick?.(); }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${linkStyles.hover} ${link.onClick ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${linkStyles.dot}`} />
                  <span className={`${linkStyles.text} truncate`}>{link.label}</span>
                </span>
                <span className={`font-bold shrink-0 ${linkStyles.text}`}>{link.count}</span>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  if (splitMode && leftData && rightData) {
    return (
      <div
        onClick={onClick}
        className={`${className} ${onClick ? "cursor-pointer" : ""} group bg-surface-card p-4 rounded-xl shadow-sm border border-border hover:shadow-md transition-all duration-200`}
      >
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-bold text-text-primary">{title}</p>
          <div className={`w-8 h-8 ${styles.bg} rounded-lg flex items-center justify-center`}>
            <Icon className={`w-4 h-4 ${styles.text}`} />
          </div>
        </div>
        <div className="flex items-start">
          <div className="flex-1 pr-3 border-r border-border">
            <p className="text-xs font-semibold text-text-muted uppercase mb-1">{leftData.label}</p>
            <p className={`text-xl font-bold ${styles.text}`}>{leftData.count}</p>
            {leftData.total > 0 && <p className={`text-[10px] mt-0.5 ${styles.text}`}>Total {leftData.total}</p>}
            {renderSubLinks(leftData.subLinks)}
          </div>
          <div className="flex-1 pl-3">
            <p className="text-xs font-semibold text-text-muted uppercase mb-1">{rightData.label}</p>
            <p className={`text-xl font-bold ${styles.text}`}>{rightData.count}</p>
            {rightData.total > 0 && <p className={`text-[10px] mt-0.5 ${styles.text}`}>Total {rightData.total}</p>}
            {renderSubLinks(rightData.subLinks)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`${className} ${onClick ? "cursor-pointer" : ""} group bg-surface-card p-4 sm:p-5 rounded-2xl shadow-sm border border-border hover:shadow-md transition-all duration-200 flex flex-col justify-between`}
    >
      <div>
        <div className="flex items-center justify-between gap-2.5 mb-2.5 sm:mb-3">
          <p className="text-xs sm:text-sm font-semibold text-text-secondary truncate">{title}</p>
          <div className={`w-8 h-8 sm:w-9 sm:h-9 ${styles.bg} rounded-xl flex items-center justify-center shrink-0`}>
            <Icon className={`w-4 h-4 ${styles.text}`} />
          </div>
        </div>

        {headerRight && (
          <div className="mb-2.5 sm:mb-3">
            {headerRight}
          </div>
        )}

        <div>
          <p className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${styles.text}`}>{count}</p>
          {total !== undefined && <p className="text-[11px] sm:text-xs font-medium text-text-muted mt-0.5 sm:mt-1">Out of {total}</p>}
        </div>
      </div>

      <div className="mt-1">
        {renderSubLinks(subLinks)}
      </div>

      {subGroups && subGroups.length > 0 && (
        <div className="mt-3 pt-3 flex flex-col gap-4 border-t border-border">
          {subGroups.map((group, groupIdx) => (
            <div key={groupIdx} className="space-y-1">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-1">{group.title}</p>
              {group.links.map((link, idx) => {
                const linkStyles = subLinkColorMap[link.color] || subLinkColorMap.gray;
                return (
                  <div key={idx} className="w-full">
                      <button
                        onClick={(e) => { e.stopPropagation(); if (link.onClick) link.onClick(); }}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${linkStyles.hover} ${link.onClick ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${linkStyles.dot}`} />
                          <span className={`${linkStyles.text} truncate`}>{link.label}</span>
                        </span>
                        <span className={`font-bold shrink-0 ${linkStyles.text}`}>{link.count}</span>
                      </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StatusCard;
