import React from 'react';
import { WINGSCORE_ICONS, type WingScoreIconKey } from '../assets/wingscoreIcons';

interface WingScoreIconProps {
  icon: WingScoreIconKey;
  className?: string;
  title?: string;
}

export const WingScoreIcon: React.FC<WingScoreIconProps> = React.memo(
  ({ icon, className = 'w-7 h-7', title }) => {
    const def = WINGSCORE_ICONS[icon];
    return (
      <svg
        viewBox={def.viewBox}
        className={className}
        aria-label={title}
        role={title ? 'img' : undefined}
        aria-hidden={title ? undefined : true}
        dangerouslySetInnerHTML={{ __html: def.innerHtml }}
      />
    );
  }
);

WingScoreIcon.displayName = 'WingScoreIcon';
