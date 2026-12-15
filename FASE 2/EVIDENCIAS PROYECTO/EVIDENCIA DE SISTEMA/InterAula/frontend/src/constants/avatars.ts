/**
 * Catálogo oficial de los 5 avatares genéricos ofrecidos por InterAula
 * y utilidades seguras para validar y comprimir fotos de perfil subidas por el usuario.
 */

export interface PlatformAvatarPreset {
  id: string;
  label: string;
  url: string;
}

export const PLATFORM_AVATAR_PRESETS: readonly PlatformAvatarPreset[] = [
  { id: 'preset-1', label: 'Académico', url: '/avatars/preset-1.svg' },
  { id: 'preset-2', label: 'Ciencia', url: '/avatars/preset-2.svg' },
  { id: 'preset-3', label: 'Creativo', url: '/avatars/preset-3.svg' },
  { id: 'preset-4', label: 'Tecnología', url: '/avatars/preset-4.svg' },
  { id: 'preset-5', label: 'Comunidad', url: '/avatars/preset-5.svg' },
] as const;

export const PROFILE_AVATAR_UPDATED_EVENT = 'interaula:profile-avatar-updated';

const PRESET_PATTERN = /^\/avatars\/preset-[1-5]\.svg$/;
const DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const HTTPS_PATTERN = /^https:\/\/[^\s]+$/i;

export function sanitizeAvatarUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (PRESET_PATTERN.test(trimmed) || DATA_IMAGE_PATTERN.test(trimmed) || HTTPS_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Redimensiona y recorta al centro una imagen seleccionada por el usuario a 256x256 px
 * en formato WebP/JPEG liviano para carga instantánea sin sobrecargar la base de datos.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Formato no compatible. Usa una imagen PNG, JPG o WebP.');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('La imagen supera el máximo de 6 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No pudimos leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
    el.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tu navegador no permite procesar imágenes en este momento.');
  }

  const minSide = Math.min(img.width, img.height);
  const sx = Math.floor((img.width - minSide) / 2);
  const sy = Math.floor((img.height - minSide) / 2);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  let output = canvas.toDataURL('image/webp', 0.84);
  if (!output.startsWith('data:image/webp')) {
    output = canvas.toDataURL('image/jpeg', 0.84);
  }
  if (output.length > 350_000) {
    output = canvas.toDataURL('image/jpeg', 0.72);
  }
  return output;
}
