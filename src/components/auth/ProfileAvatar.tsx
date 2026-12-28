import type { ReactNode } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface ProfileAvatarProps {
  user: { id: string; name: string; avatar?: string | null };
  className?: string;
  fallback?: ReactNode;
}

export function ProfileAvatar({ user, className, fallback }: ProfileAvatarProps) {
  return (
    <Avatar key={JSON.stringify([user.id, user.avatar])} className={className} aria-hidden="true">
      {user.avatar && <AvatarImage src={user.avatar} alt="" className="object-cover" />}
      <AvatarFallback className="bg-gradient-neon font-bold text-primary-foreground">
        {fallback ?? (user.name.trim().charAt(0) || '?')}
      </AvatarFallback>
    </Avatar>
  );
}
