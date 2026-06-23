import React from 'react';
import { Clock } from 'lucide-react';

export type SubLink = {
  label: string;
  count: number;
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
  yellow: { text: "text-yellow-600", bg: "bg-yellow-100" },
  green: { text: "text-green-600", bg: "bg-green-100" },
  red: { text: "text-red-600", bg: "bg-red-100" },
  blue: { text: "text-blue-600", bg: "bg-blue-100" },
  purple: { text: "text-purple-600", bg: "bg-purple-100" },
  indigo: { text: "text-indigo-600", bg: "bg-indigo-100" },
};

const subLinkColorMap: Record<string, { dot: string; text: string; hover: string }> = {
  red: { dot: "bg-red-500", text: "text-red-700", hover: "hover:bg-red-50" },
  yellow: { dot: "bg-yellow-500", text: "text-yellow-700", hover: "hover:bg-yellow-50" },
  green: { dot: "bg-green-500", text: "text-green-700", hover: "hover:bg-green-50" },
  blue: { dot: "bg-blue-500", text: "text-blue-700", hover: "hover:bg-blue-50" },
  purple: { dot: "bg-purple-500", text: "text-purple-700", hover: "hover:bg-purple-50" },
  indigo: { dot: "bg-indigo-500", text: "text-indigo-700", hover: "hover:bg-indigo-50" },
  gray: { dot: "bg-gray-400", text: "text-gray-600", hover: "hover:bg-gray-50" },
};

const StatusCard = ({
  title, count, total, color = "blue", onClick, icon, subLinks, subGroups, splitMode, leftData, rightData, className = "", gridMode = false, headerRight
}: StatusCardProps) => {
  const styles = colorMap[color];
  const Icon = icon ?? Clock;

  const renderSubLinks = (links?: SubLink[]) => {
    if (!links || links.length === 0) return null;
    return (
      <div className={`mt-3 pt-3 border-t border-gray-100 ${gridMode ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2" : "space-y-1"}`}>
        {links.map((link, idx) => {
          const linkStyles = subLinkColorMap[link.color] || subLinkColorMap.gray;
          return (
            <div key={idx} className="w-full">
              <button
                onClick={(e) => { e.stopPropagation(); link.onClick?.(); }}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${linkStyles.hover} ${link.onClick ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${linkStyles.dot}`} />
                  <span className={linkStyles.text}>{link.label}</span>
                </span>
                <span className={`font-bold ${linkStyles.text}`}>{link.count}</span>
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
        className={`${className} ${onClick ? "cursor-pointer" : ""} group bg-white p-4 rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-all duration-200`}
      >
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-bold text-gray-800">{title}</p>
          <div className={`w-8 h-8 ${styles.bg} rounded-lg flex items-center justify-center`}>
            <Icon className={`w-4 h-4 ${styles.text}`} />
          </div>
        </div>
        <div className="flex items-start">
          <div className="flex-1 pr-3 border-r border-gray-200">
            <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{leftData.label}</p>
            <p className={`text-xl font-bold ${styles.text}`}>{leftData.count}</p>
            {leftData.total > 0 && <p className={`text-[10px] mt-0.5 ${styles.text}`}>Total {leftData.total}</p>}
            {renderSubLinks(leftData.subLinks)}
          </div>
          <div className="flex-1 pl-3">
            <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{rightData.label}</p>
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
      className={`${className} ${onClick ? "cursor-pointer" : ""} group bg-white p-6 rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-all duration-200`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className={`flex flex-wrap items-center justify-between gap-2 ${headerRight ? 'mb-2' : 'mb-1'}`}>
            <p className="text-sm font-medium text-gray-600">{title}</p>
            {headerRight}
          </div>
          <p className={`text-2xl font-semibold ${styles.text}`}>{count}</p>
          {total !== undefined && <p className={`text-xs mt-1 ${styles.text}`}>Out of {total}</p>}
        </div>

        <div className={`w-12 h-12 ${styles.bg} rounded-lg flex items-center justify-center shrink-0 overflow-hidden`}>
          <Icon className={`w-5 h-5 ${styles.text}`} />
        </div>
      </div>

      {renderSubLinks(subLinks)}

      {subGroups && subGroups.length > 0 && (
        <div className="mt-3 pt-3 flex flex-col gap-4 border-t border-gray-100">
          {subGroups.map((group, groupIdx) => (
            <div key={groupIdx} className="space-y-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{group.title}</p>
              {group.links.map((link, idx) => {
                const linkStyles = subLinkColorMap[link.color] || subLinkColorMap.gray;
                return (
                  <div key={idx} className="w-full">
                    <button
                      onClick={(e) => { e.stopPropagation(); if (link.onClick) link.onClick(); }}
                      className={`w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs font-medium transition-colors ${linkStyles.hover} ${link.onClick ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${linkStyles.dot}`} />
                        <span className={linkStyles.text}>{link.label}</span>
                      </span>
                      <span className={`font-bold ${linkStyles.text}`}>{link.count}</span>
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
