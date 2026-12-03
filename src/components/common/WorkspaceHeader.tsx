import React from 'react';

interface WorkspaceHeaderProps {
  title: string;
  description: string;
  meta?: string;
  actions?: React.ReactNode;
}

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  title,
  description,
  meta,
  actions,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
      <div className="space-y-1 min-w-0">
        {meta && (
          <div className="text-xs font-medium text-[#856B5E] dark:text-[#B89D8B]">{meta}</div>
        )}
        <h1 className="text-2xl font-display font-bold tracking-tight text-[#1F1612] dark:text-[#FFF7ED]">
          {title}
        </h1>
        <p className="text-sm text-[#5C473C] dark:text-[#E7D2C3] max-w-3xl leading-relaxed">
          {description}
        </p>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
};
