import { useState } from 'react';
import { sanitizeAvatarUrl } from '../../constants/avatars';
import '../../styles/avatarPicker.css';

interface UserAvatarProps {
  src?: string | null;
  alt?: string;
  size?: number;
  className?: string;
}

/**
 * Avatar reutilizable de InterAula:
 * - Si el usuario tiene foto propia o avatar genérico elegido, muestra la imagen.
 * - Si eligió "Ninguna" (o no tiene imagen válida), muestra la silueta clásica de usuario.
 */
export default function UserAvatar({ src, alt = 'Foto de perfil', size = 40, className = '' }: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const safeSrc = sanitizeAvatarUrl(src);
  const showImage = Boolean(safeSrc && failedSrc !== safeSrc);

  return (
    <span
      className={`ia-avatar-frame ${showImage ? 'is-photo' : 'is-silhouette'} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-label={showImage ? undefined : alt}
    >
      {showImage ? (
        <img
          src={safeSrc!}
          alt={alt}
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(safeSrc)}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          width={Math.round(size * 0.72)}
          height={Math.round(size * 0.72)}
          aria-hidden="true"
          className="ia-avatar-silhouette-svg"
        >
          <circle cx="32" cy="23" r="11" fill="currentColor" />
          <path d="M13 55c2-11.5 9.8-18 19-18s17 6.5 19 18" fill="currentColor" />
        </svg>
      )}
    </span>
  );
}
