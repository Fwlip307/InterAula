import { useEffect, useState, type FormEvent } from 'react';
import { moderationService, type Measure } from '../../services/moderation.service';
import { supportService } from '../../services/support.service';
import type { Incident } from '../../types/support';
import { formatBanDuration } from '../../utils/banDuration';
import { ShieldCheckIcon, AlertCircleIcon, ClockIcon, LogOutIcon, CheckCircleIcon } from '../common/Icons';
import '../../styles/support.css';

interface BannedAccountScreenProps {
  onRefreshStatus: () => void;
  onSignOut: () => Promise<void>;
}

export default function BannedAccountScreen({ onRefreshStatus, onSignOut }: BannedAccountScreenProps) {
  const [loading, setLoading] = useState(true);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [appealText, setAppealText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    (async () => {
      const mine = await moderationService.mine();
      const activeAccountMeasure =
        mine.items.find((item) => item.scope === 'account' && item.active === true && !item.revokedAt) ||
        mine.items.find((item) => item.scope === 'account' && !item.revokedAt) ||
        null;

      if (!active) return;
      setMeasure(activeAccountMeasure);

      if (activeAccountMeasure?.caseId) {
        try {
          const detail = await supportService.detail(activeAccountMeasure.caseId);
          if (active) setIncident(detail);
        } catch {
          if (active) setIncident(null);
        }
      } else {
        setIncident(null);
      }
    })()
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No pudimos cargar los detalles de tu suspensión.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reload]);

  async function handleSubmitAppeal(event: FormEvent) {
    event.preventDefault();
    if (!incident || busy || appealText.trim().length < 20) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await supportService.act(incident.id, 'appeal', appealText.trim(), incident.revision);
      setIncident(updated);
      setAppealText('');
      setNotice('Tu apelación fue enviada correctamente. Un administrador distinto revisará tu caso.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos enviar tu apelación. Intenta nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendFollowUp(event: FormEvent) {
    event.preventDefault();
    if (!incident || busy || replyText.trim().length < 10) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await supportService.act(incident.id, 'reply', replyText.trim(), incident.revision);
      setIncident(updated);
      setReplyText('');
      setNotice('Tus antecedentes adicionales fueron enviados al equipo de revisión.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos enviar tu mensaje.');
    } finally {
      setBusy(false);
    }
  }

  const duration = measure ? formatBanDuration(measure.startsAt, measure.endsAt) : null;
  const canAppeal = Boolean(incident && incident.canAppeal && !incident.appealUsed);
  const appealed = Boolean(incident && (incident.appealUsed || incident.status === 'appealed'));

  return (
    <div className="ia-banned-shell">
      <section className="ia-banned-card" aria-labelledby="banned-screen-title">
        <div className="ia-banned-header">
          <div className="ia-banned-badge">
            <AlertCircleIcon size={18} />
            <span>Cuenta suspendida</span>
          </div>
          <h1 id="banned-screen-title">Tu cuenta se encuentra baneada temporal o permanentemente</h1>
          <p className="ia-banned-lead">
            Mientras la suspensión esté activa no podrás acceder a las funciones de la plataforma. Tus datos e historial se conservan y puedes apelar esta decisión aquí mismo.
          </p>
        </div>

        {loading && <p role="status">Cargando información de tu suspensión…</p>}
        {error && (
          <div className="ia-support-error" role="alert">
            <p>{error}</p>
          </div>
        )}
        {notice && (
          <div className="ia-banned-notice" role="status">
            <CheckCircleIcon size={17} />
            <span>{notice}</span>
          </div>
        )}

        {!loading && measure && duration && (
          <div className="ia-banned-details">
            <div className="ia-banned-meta-grid">
              <div className="ia-banned-meta-item">
                <span className="ia-banned-meta-label">
                  <ClockIcon size={15} /> Duración del ban
                </span>
                <strong className={duration.isPermanent ? 'ia-banned-permanent' : ''}>
                  {duration.label}
                </strong>
                {duration.remainingText && <small>{duration.remainingText}</small>}
              </div>

              <div className="ia-banned-meta-item">
                <span className="ia-banned-meta-label">
                  <ShieldCheckIcon size={15} /> Vigencia
                </span>
                <strong>
                  {duration.isPermanent
                    ? 'Sin fecha de término automática'
                    : `Hasta el ${duration.endsAtFormatted}`}
                </strong>
                <small>
                  Aplicada el {new Date(measure.startsAt).toLocaleString('es-CL')}
                </small>
              </div>
            </div>

            <div className="ia-banned-reason-box">
              <h2>Motivo informado</h2>
              <p className="ia-support-text">{measure.reason}</p>
            </div>
          </div>
        )}

        {!loading && canAppeal && (
          <form className="ia-banned-appeal-form" onSubmit={handleSubmitAppeal}>
            <h2>Apelar esta suspensión</h2>
            <p>
              Explica por qué consideras que la medida debería revisarse o levantarse. Tu apelación llegará al panel de Administración para ser evaluada por una persona autorizada.
            </p>
            <label htmlFor="banned-appeal-textarea">
              Motivo de tu apelación ({appealText.trim().length} / 20 caracteres mínimos)
              <textarea
                id="banned-appeal-textarea"
                rows={4}
                required
                minLength={20}
                maxLength={4000}
                disabled={busy}
                placeholder="Explica qué ocurrió y por qué solicitas que se levante la suspensión..."
                value={appealText}
                onChange={(e) => setAppealText(e.target.value)}
              />
            </label>
            <button
              type="submit"
              className="ia-btn-primary"
              disabled={busy || appealText.trim().length < 20}
            >
              {busy ? 'Enviando apelación…' : 'Enviar apelación'}
            </button>
          </form>
        )}

        {!loading && appealed && incident && (
          <div className="ia-banned-appeal-status">
            <div className="ia-banned-appeal-pill">
              <CheckCircleIcon size={16} />
              <span>Apelación registrada · En revisión por Administración</span>
            </div>
            <p>
              Ya enviaste tu solicitud de apelación. Un administrador revisará tus antecedentes y podrás ver la respuesta aquí.
            </p>
            {incident.events.length > 0 && (
              <ol className="ia-support-timeline">
                {incident.events.map((ev) => (
                  <li key={ev.id}>
                    <strong>{ev.actor}</strong> ·{' '}
                    <time dateTime={ev.createdAt}>{new Date(ev.createdAt).toLocaleString('es-CL')}</time>
                    <p className="ia-support-text">{ev.body}</p>
                  </li>
                ))}
              </ol>
            )}
            {['open', 'under_review', 'awaiting_reply', 'appealed'].includes(incident.status) && (
              <form className="ia-banned-appeal-form" onSubmit={handleSendFollowUp}>
                <label htmlFor="banned-followup-textarea">
                  Agregar antecedentes adicionales ({replyText.trim().length} / 10 caracteres mínimos)
                  <textarea
                    id="banned-followup-textarea"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={4000}
                    disabled={busy}
                    placeholder="Si necesitas aclarar algún punto adicional para el equipo..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="ia-btn-secondary"
                  disabled={busy || replyText.trim().length < 10}
                >
                  {busy ? 'Enviando…' : 'Enviar aclaración'}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="ia-banned-actions">
          <button
            type="button"
            className="ia-btn-secondary"
            disabled={loading || busy}
            onClick={() => {
              setReload((n) => n + 1);
              onRefreshStatus();
            }}
          >
            Comprobar si ya se levantó el ban
          </button>
          <button
            type="button"
            className="ia-btn-secondary"
            onClick={() => void onSignOut()}
          >
            <LogOutIcon size={16} /> Cerrar sesión
          </button>
        </div>
      </section>
    </div>
  );
}
