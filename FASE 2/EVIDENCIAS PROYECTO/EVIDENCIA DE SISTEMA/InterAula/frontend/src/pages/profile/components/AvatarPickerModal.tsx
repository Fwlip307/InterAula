import { useRef, useState, type ChangeEvent } from 'react';
import {
  PLATFORM_AVATAR_PRESETS,
  compressAvatarFile,
  sanitizeAvatarUrl,
} from '../../../constants/avatars';
import UserAvatar from '../../../components/common/UserAvatar';
import { UploadCloudIcon, XIcon, CheckIcon } from '../../../components/common/Icons';
import '../../../styles/avatarPicker.css';

interface AvatarPickerModalProps {
  isOpen: boolean;
  currentAvatarUrl: string | null;
  displayName: string;
  saving: boolean;
  onClose: () => void;
  onSave: (nextAvatarUrl: string | null) => Promise<void>;
}

export default function AvatarPickerModal({
  isOpen,
  currentAvatarUrl,
  displayName,
  saving,
  onClose,
  onSave,
}: AvatarPickerModalProps) {
  const [selectedUrl, setSelectedUrl] = useState<string | null>(() => sanitizeAvatarUrl(currentAvatarUrl));
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const isPreset = PLATFORM_AVATAR_PRESETS.some((p) => p.url === selectedUrl);
  const isCustomPhoto = Boolean(selectedUrl && !isPreset);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setProcessing(true);
    setErrorMsg('');
    try {
      const compressed = await compressAvatarFile(file);
      setSelectedUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos cargar esa imagen.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirm = async () => {
    setErrorMsg('');
    try {
      await onSave(selectedUrl);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No pudimos guardar tu foto de perfil.');
    }
  };

  return (
    <div
      className="ia-avatar-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ia-avatar-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="ia-avatar-modal">
        <header className="ia-avatar-modal-head">
          <div>
            <h2 id="ia-avatar-modal-title">Foto de perfil</h2>
            <p>Sube tu propia imagen, elige uno de los 5 avatares de InterAula o usa la silueta clásica.</p>
          </div>
          <button
            type="button"
            className="ia-avatar-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar selector de foto"
          >
            <XIcon size={18} />
          </button>
        </header>

        <div className="ia-avatar-preview-strip">
          <UserAvatar src={selectedUrl} alt={displayName} size={84} />
          <div className="ia-avatar-preview-meta">
            <strong>{displayName}</strong>
            <span>
              {selectedUrl === null
                ? 'Sin foto (silueta clásica de usuario)'
                : isPreset
                  ? `Avatar de InterAula · ${PLATFORM_AVATAR_PRESETS.find((p) => p.url === selectedUrl)?.label || ''}`
                  : 'Foto personalizada lista para guardar'}
            </span>
            <div className="ia-avatar-upload-row">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="ia-sr-only"
                aria-label="Subir foto desde tu dispositivo"
              />
              <button
                type="button"
                className="ia-btn-secondary"
                disabled={processing || saving}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadCloudIcon size={16} />
                <span>{processing ? 'Procesando…' : isCustomPhoto ? 'Cambiar foto subida' : 'Subir mi foto'}</span>
              </button>
              <small>PNG, JPG o WebP · recorte cuadrado automático</small>
            </div>
          </div>
        </div>

        <div className="ia-avatar-choices-block">
          <span className="ia-avatar-choices-label">Elige un avatar de la plataforma o ninguno</span>
          <div className="ia-avatar-grid" role="radiogroup" aria-label="Opciones de avatar">
            {/* Opción Ninguna (Silueta típica de usuario) */}
            <button
              type="button"
              role="radio"
              aria-checked={selectedUrl === null}
              className={`ia-avatar-tile ${selectedUrl === null ? 'is-selected' : ''}`}
              disabled={saving || processing}
              onClick={() => setSelectedUrl(null)}
            >
              <UserAvatar src={null} alt="Sin foto" size={56} />
              <span className="ia-avatar-tile-label">Ninguna</span>
              {selectedUrl === null && (
                <span className="ia-avatar-tile-check" aria-hidden="true">
                  <CheckIcon size={12} />
                </span>
              )}
            </button>

            {/* 5 Avatares genéricos ofrecidos por InterAula */}
            {PLATFORM_AVATAR_PRESETS.map((preset) => {
              const active = selectedUrl === preset.url;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`ia-avatar-tile ${active ? 'is-selected' : ''}`}
                  disabled={saving || processing}
                  onClick={() => setSelectedUrl(preset.url)}
                >
                  <UserAvatar src={preset.url} alt={preset.label} size={56} />
                  <span className="ia-avatar-tile-label">{preset.label}</span>
                  {active && (
                    <span className="ia-avatar-tile-check" aria-hidden="true">
                      <CheckIcon size={12} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <p className="ia-avatar-error" role="alert">
            {errorMsg}
          </p>
        )}

        <footer className="ia-avatar-modal-foot">
          <button type="button" className="ia-btn-secondary" disabled={saving} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="ia-btn-primary"
            disabled={saving || processing}
            onClick={() => void handleConfirm()}
          >
            {saving ? 'Guardando…' : 'Guardar foto'}
          </button>
        </footer>
      </div>
    </div>
  );
}
