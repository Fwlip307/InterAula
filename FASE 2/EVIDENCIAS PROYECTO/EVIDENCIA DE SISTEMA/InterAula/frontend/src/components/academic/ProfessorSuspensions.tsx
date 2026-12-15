import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  academicService,
  type ProfessorManagedUser,
  type ProfessorManagedUserPage,
  type ProfessorRestriction,
} from '../../services/academic.service';
import { useInventoryRevision } from '../../hooks/useInventoryRevision';
import { formatBanDuration } from '../../utils/banDuration';

export default function ProfessorSuspensions({ refreshKey }: { refreshKey: number }) {
  const revision = useInventoryRevision();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<ProfessorManagedUserPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [action, setAction] = useState<{ account: ProfessorManagedUser; restriction?: ProfessorRestriction } | null>(null);
  const [days, setDays] = useState<1 | 7>(1);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const formHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      academicService
        .professorBanUsers(search, page)
        .then((value) => {
          if (live) setData(value);
        })
        .catch((cause) => {
          if (live) setError(cause instanceof Error ? cause.message : 'No pudimos cargar los estudiantes y tutores.');
        })
        .finally(() => {
          if (live) setLoading(false);
        });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [search, page, retry, revision, refreshKey]);

  useEffect(() => {
    if (action) formHeadingRef.current?.focus();
  }, [action]);

  function openAction(account: ProfessorManagedUser, restriction?: ProfessorRestriction) {
    if (busy) return;
    setAction({ account, restriction });
    setDays(1);
    setReason('');
    setConfirmed(false);
    setActionError('');
    setMessage('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!action || busy || !confirmed || reason.trim().length < 40) return;
    setBusy(true);
    setActionError('');
    setMessage('');
    try {
      if (action.restriction) {
        await academicService.professorUnban(action.restriction.id, {
          reason: reason.trim(),
          confirmed: true,
        });
        setMessage('Suspensión temporal retirada. El usuario ya puede volver a entrar a InterAula.');
      } else {
        await academicService.professorBan(action.account.id, {
          days,
          reason: reason.trim(),
          confirmed: true,
        });
        setMessage(
          `Suspensión temporal de ${days === 1 ? '1 día' : '1 semana (7 días)'} aplicada. La persona verá el motivo, la duración y podrá apelar.`
        );
      }
      setAction(null);
      setRetry((n) => n + 1);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'No pudimos completar la acción.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ia-card ia-admin-section" aria-busy={loading}>
      <h2>Suspensiones temporales (máximo 1 semana)</h2>
      <p>
        Como profesor puedes aplicar suspensiones temporales de <strong>1 día</strong> o <strong>1 semana (7 días)</strong> a cuentas de estudiantes o tutores por faltas de convivencia. Las suspensiones de 1 mes o permanentes son exclusivas de Administración.
      </p>

      <label>
        Buscar estudiante o tutor por nombre o correo
        <input
          className="ia-input"
          type="search"
          maxLength={120}
          placeholder="Nombre o correo..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>

      {loading && <p role="status">Buscando cuentas…</p>}
      {message && <p role="status">{message}</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" className="ia-btn-secondary" onClick={() => setRetry((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {actionError && <p role="alert">{actionError}</p>}

      {action && (
        <form className="ia-admin-form ia-admin-account-action" onSubmit={handleSubmit}>
          <h3 ref={formHeadingRef} tabIndex={-1}>
            {action.restriction ? 'Quitar suspensión temporal' : 'Aplicar suspensión temporal'} ·{' '}
            {action.account.display_name || action.account.email}
          </h3>

          {!action.restriction ? (
            <>
              <label>
                Duración permitida para profesor
                <select
                  className="ia-input"
                  value={days}
                  disabled={busy}
                  onChange={(e) => setDays(Number(e.target.value) === 7 ? 7 : 1)}
                >
                  <option value={1}>1 día</option>
                  <option value={7}>1 semana (7 días · máximo permitido)</option>
                </select>
              </label>
              <p>
                Al ingresar, la persona verá que su cuenta está suspendida, por cuánto tiempo y podrá enviar una apelación a Administración.
              </p>
            </>
          ) : (
            <p>
              Al quitar la suspensión, el usuario recuperará el acceso a su cuenta. Esta acción queda registrada en el historial.
            </p>
          )}

          <label>
            Motivo ({reason.trim().length} / 40 caracteres mínimos)
            <textarea
              className="ia-input"
              required
              minLength={40}
              maxLength={2000}
              disabled={busy}
              placeholder="Describe brevemente el motivo de la medida o por qué se levanta..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>

          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Revisé la cuenta seleccionada y confirmo esta decisión.
          </label>

          <div className="ia-admin-row">
            <button
              type="submit"
              className="ia-btn-primary"
              disabled={busy || !confirmed || reason.trim().length < 40}
            >
              {busy
                ? 'Guardando…'
                : action.restriction
                  ? 'Confirmar levantamiento'
                  : 'Confirmar suspensión temporal'}
            </button>
            <button
              type="button"
              className="ia-btn-secondary"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {data && !loading && (
        <>
          <p>
            {data.total} cuentas encontradas. Página {data.page} de{' '}
            {Math.max(1, Math.ceil(data.total / data.pageSize))}.
          </p>
          <div className="ia-admin-list">
            {data.items.map((account) => {
              const activeBan = account.restrictions[0] || null;
              const banInfo = activeBan ? formatBanDuration(activeBan.startsAt, activeBan.endsAt) : null;
              return (
                <article key={account.id}>
                  <div className="ia-admin-user-detail">
                    <strong>
                      {account.display_name ||
                        [account.first_name, account.last_name].filter(Boolean).join(' ') ||
                        'Cuenta sin nombre'}
                    </strong>
                    <p>{account.email}</p>
                    {account.career && <p>{account.career}</p>}
                    {activeBan && banInfo ? (
                      <div className="ia-admin-restriction">
                        <p>
                          <strong>
                            Baneado ({banInfo.label})
                            {banInfo.endsAtFormatted ? ` · hasta ${banInfo.endsAtFormatted}` : ''}
                          </strong>
                        </p>
                        <p><strong>Motivo:</strong> {activeBan.reason}</p>
                        {activeBan.appealed && (
                          <p>
                            <strong>Apelación del estudiante:</strong>{' '}
                            {activeBan.appealMessage || 'El usuario envió una apelación.'}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p>Sin suspensión activa</p>
                    )}
                  </div>

                  <div className="ia-admin-user-actions">
                    {!activeBan ? (
                      <button
                        type="button"
                        className="ia-btn-secondary"
                        disabled={busy}
                        onClick={() => openAction(account)}
                      >
                        Banear temporalmente
                      </button>
                    ) : activeBan.canRevoke ? (
                      <button
                        type="button"
                        className="ia-btn-primary"
                        disabled={busy}
                        onClick={() => openAction(account, activeBan)}
                      >
                        Quitar ban
                      </button>
                    ) : (
                      <p>Emitido por otro responsable o permanente (solo Administración)</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {!data.items.length && <p>No hay cuentas que coincidan con esta búsqueda.</p>}
          <div className="ia-admin-row">
            <button
              type="button"
              disabled={busy || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={busy || page * data.pageSize >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </section>
  );
}
