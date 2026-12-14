import React from 'react';
import { getBirdAvatarSrc } from '../data/birdAvatars';

interface BirdAvatarProps {
  avatarId?: string | null;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  badge?: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<BirdAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-12 h-12 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
  xl: 'w-24 h-24 rounded-2xl',
};

export const BirdAvatar: React.FC<BirdAvatarProps> = React.memo(
  ({ avatarId, alt, size = 'md', className = '', badge }) => {
    return (
      <div className={`relative shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
        <img
          src={getBirdAvatarSrc(avatarId)}
          alt={alt}
          loading="lazy"
          className={`w-full h-full object-cover ${SIZE_CLASSES[size]} border border-[var(--ws-border)]`}
        />
        {badge && <div className="absolute -bottom-1 -right-1">{badge}</div>}
      </div>
    );
  }
);

BirdAvatar.displayName = 'BirdAvatar';
