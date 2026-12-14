/**
 * Utilidades puras para describir la duración y el tiempo restante de una suspensión/ban.
 */

export interface BanDurationInfo {
  label: string;
  isPermanent: boolean;
  remainingText: string | null;
  endsAtFormatted: string | null;
}

export function formatBanDuration(startsAt: string, endsAt: string | null, nowMs = Date.now()): BanDurationInfo {
  if (!endsAt) {
    return {
      label: 'Permanente',
      isPermanent: true,
      remainingText: 'Sin vencimiento automático',
      endsAtFormatted: null,
    };
  }

  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  const totalHours = Number.isFinite(startMs) && Number.isFinite(endMs)
    ? Math.max(1, Math.round((endMs - startMs) / 3_600_000))
    : 24;

  let label: string;
  if (totalHours <= 36) {
    label = '1 día';
  } else if (totalHours <= 24 * 10) {
    label = '1 semana (7 días)';
  } else if (totalHours <= 24 * 35) {
    label = '1 mes (30 días)';
  } else {
    const days = Math.max(1, Math.round(totalHours / 24));
    label = `${days} días`;
  }

  let remainingText = 'Finalizando...';
  if (Number.isFinite(endMs)) {
    const diffMs = endMs - nowMs;
    if (diffMs <= 0) {
      remainingText = 'Plazo cumplido · actualiza para volver a entrar';
    } else {
      const remHours = Math.floor(diffMs / 3_600_000);
      const remDays = Math.floor(remHours / 24);
      const leftHours = remHours % 24;
      const remMinutes = Math.max(1, Math.floor((diffMs % 3_600_000) / 60_000));
      if (remDays >= 1) {
        remainingText = leftHours > 0
          ? `Quedan ${remDays} ${remDays === 1 ? 'día' : 'días'} y ${leftHours} h`
          : `Quedan ${remDays} ${remDays === 1 ? 'día' : 'días'}`;
      } else if (remHours >= 1) {
        remainingText = `Quedan ${remHours} h y ${remMinutes} min`;
      } else {
        remainingText = `Quedan ${remMinutes} min`;
      }
    }
  }

  const endsAtFormatted = Number.isFinite(endMs)
    ? new Date(endMs).toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return {
    label,
    isPermanent: false,
    remainingText,
    endsAtFormatted,
  };
}
