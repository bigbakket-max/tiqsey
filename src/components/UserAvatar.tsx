import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';

interface UserAvatarProps {
  src?: string | null;
  name?: string;
  iconClassName?: string;
  imgClassName?: string;
  fallbackClassName?: string;
}

export default function UserAvatar({
  src,
  name = 'User profile',
  iconClassName = 'w-4 h-4',
  imgClassName = 'w-full h-full rounded-full object-cover',
  fallbackClassName = 'w-full h-full rounded-full bg-rose-50 dark:bg-rose-950/50 text-[#E3000F] flex items-center justify-center',
}: UserAvatarProps) {
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const [verifiedSrc, setVerifiedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!normalizedSrc) {
      setVerifiedSrc(null);
      return;
    }

    let cancelled = false;
    setVerifiedSrc(null);

    const probe = new Image();
    probe.referrerPolicy = 'no-referrer';
    probe.onload = () => {
      if (!cancelled && probe.naturalWidth > 0) {
        setVerifiedSrc(normalizedSrc);
      }
    };
    probe.onerror = () => {
      if (!cancelled) {
        setVerifiedSrc(null);
      }
    };
    probe.src = normalizedSrc;

    return () => {
      cancelled = true;
    };
  }, [normalizedSrc]);

  if (!normalizedSrc || verifiedSrc !== normalizedSrc) {
    return (
      <span className={fallbackClassName} aria-label={name}>
        <User className={iconClassName} />
      </span>
    );
  }

  return (
    <img
      src={verifiedSrc}
      alt={name}
      className={imgClassName}
      referrerPolicy="no-referrer"
      decoding="async"
      onError={() => setVerifiedSrc(null)}
    />
  );
}
