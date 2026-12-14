/**
 * learningGameEngine.ts
 * Motor puro y determinista del Juego Visual de Aprendizaje con IA de InterAula.
 * Gestiona las casillas del tablero, avance del explorador, escudos/modo sin presión,
 * comodines pedagógicos (50/50, pista IA, escudo extra) y puntaje de expedición.
 */

export type GameWorldId = 'cumbre_academica' | 'circuito_logico' | 'expedicion_cientifica';
export type GamePaceMode = 'challenge' | 'calm';
export type BoardNodeStatus = 'start' | 'conquered' | 'repaired' | 'active' | 'locked';

export interface GameWorldDefinition {
  id: GameWorldId;
  name: string;
  subtitle: string;
  stationPrefix: string;
  bossLabel: string;
}

export const GAME_WORLDS: GameWorldDefinition[] = [
  {
    id: 'cumbre_academica',
    name: 'Ascenso a la Cumbre',
    subtitle: 'Avanza campamento por campamento resolviendo casos reales hasta alcanzar el observatorio final.',
    stationPrefix: 'Campamento',
    bossLabel: 'Cumbre Final',
  },
  {
    id: 'circuito_logico',
    name: 'Circuito de Energía',
    subtitle: 'Activa nodos interconectados superando retos lógicos hasta encender el núcleo central.',
    stationPrefix: 'Nodo',
    bossLabel: 'Núcleo Maestro',
  },
  {
    id: 'expedicion_cientifica',
    name: 'Ruta de Islas',
    subtitle: 'Cruza puentes entre islas de descubrimiento respondiendo problemas generados con IA.',
    stationPrefix: 'Isla',
    bossLabel: 'Faro Mayor',
  },
];

export interface BoardCoordinate {
  index: number;
  x: number;
  y: number;
  label: string;
  isStart?: boolean;
  isBoss?: boolean;
}

export interface GameAnswerTurnInput {
  currentIndex: number;
  totalStages: number;
  isCorrect: boolean;
  paceMode: GamePaceMode;
  shields: number;
  shieldGuardActive: boolean;
  streak: number;
  maxStreak: number;
  xp: number;
  isBossStage: boolean;
}

export interface GameAnswerTurnResult {
  canAdvance: boolean;
  isGameOver: boolean;
  isVictoryOnAdvance: boolean;
  nextShields: number;
  shieldConsumed: boolean;
  shieldGuardUsed: boolean;
  nextStreak: number;
  nextMaxStreak: number;
  xpEarned: number;
  nextXp: number;
  nodeOutcome: 'conquered' | 'repaired' | 'blocked';
}

export interface GameRunHistoryEntry {
  id: string;
  subject: string;
  topic?: string;
  worldId: GameWorldId;
  conqueredCount: number;
  totalStages: number;
  xp: number;
  maxStreak: number;
  completedVictory: boolean;
  completedAt: string;
}

const STORAGE_PREFIX = 'interaula_learning_game_v1_';

/**
 * Construye las coordenadas visuales (viewBox 860x240) para el tablero interactivo,
 * incluyendo la casilla de salida (0) y las N estaciones de reto (1..totalStages).
 */
export function buildBoardCoordinates(
  totalStages: number,
  world: GameWorldDefinition
): BoardCoordinate[] {
  const safeCount = Math.max(3, Math.min(8, totalStages));
  const totalNodes = safeCount + 1; // Incluye base de inicio (0)
  const startX = 68;
  const endX = 792;
  const stepX = (endX - startX) / (totalNodes - 1);
  const verticalPattern = [174, 92, 166, 78, 162, 86, 156, 72, 118];

  const nodes: BoardCoordinate[] = [];
  for (let i = 0; i < totalNodes; i += 1) {
    const isStart = i === 0;
    const isBoss = i === totalNodes - 1;
    const x = Math.round(startX + stepX * i);
    const y = isBoss ? 84 : verticalPattern[i % verticalPattern.length];
    const label = isStart
      ? 'Salida'
      : isBoss
        ? world.bossLabel
        : `${world.stationPrefix} ${i}`;

    nodes.push({
      index: i,
      x,
      y,
      label,
      isStart,
      isBoss,
    });
  }

  return nodes;
}

/**
 * Construye una curva SVG suave (Cubic Bezier) que une una secuencia de coordenadas.
 */
export function buildSmoothSvgPath(points: Pick<BoardCoordinate, 'x' | 'y'>[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = Math.round((curr.x + next.x) / 2);
    d += ` C ${midX} ${curr.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return d;
}

/**
 * Selecciona hasta 2 opciones incorrectas para descartar en el comodín 50/50,
 * garantizando que jamás se elimine la alternativa correcta.
 */
export function pickFiftyFiftyHiddenOptionIds(
  options: { id: string; text: string }[],
  correctOptionId: string
): string[] {
  const wrongIds = options
    .map((opt) => opt.id)
    .filter((id) => id !== correctOptionId);

  if (wrongIds.length <= 1) {
    return wrongIds;
  }
  const maxToRemove = Math.min(2, wrongIds.length - 0);
  return wrongIds.slice(0, maxToRemove);
}

/**
 * Resuelve el turno del jugador al contestar una estación del tablero.
 * - Si acierta: suma XP + bono de racha (doble en la estación cumbre), conquista la estación y habilita avanzar.
 * - Si falla:
 *   - En modo 'calm' o con Escudo Protector activo: no pierde escudos y puede avanzar tras leer la explicación ('repaired').
 *   - En modo 'challenge': descuenta 1 escudo; si aún quedan escudos (> 0), repara la estación y sigue en juego; si llega a 0, termina la expedición.
 */
export function resolveGameTurn(input: GameAnswerTurnInput): GameAnswerTurnResult {
  if (input.isCorrect) {
    const nextStreak = input.streak + 1;
    const nextMaxStreak = Math.max(input.maxStreak, nextStreak);
    const basePoints = input.isBossStage ? 180 : 100;
    const streakBonus = Math.min(100, (nextStreak - 1) * 25);
    const xpEarned = basePoints + streakBonus;
    const isFinalNode = input.currentIndex >= input.totalStages - 1;

    return {
      canAdvance: true,
      isGameOver: false,
      isVictoryOnAdvance: isFinalNode,
      nextShields: input.shields,
      shieldConsumed: false,
      shieldGuardUsed: false,
      nextStreak,
      nextMaxStreak,
      xpEarned,
      nextXp: input.xp + xpEarned,
      nodeOutcome: 'conquered',
    };
  }

  // Respuesta incorrecta con Escudo Protector activo o Modo Sin Presión
  if (input.paceMode === 'calm' || input.shieldGuardActive) {
    const isFinalNode = input.currentIndex >= input.totalStages - 1;
    const recoveryXp = 30;
    return {
      canAdvance: true,
      isGameOver: false,
      isVictoryOnAdvance: isFinalNode,
      nextShields: input.shields,
      shieldConsumed: false,
      shieldGuardUsed: input.shieldGuardActive,
      nextStreak: input.shieldGuardActive ? input.streak : 0,
      nextMaxStreak: input.maxStreak,
      xpEarned: recoveryXp,
      nextXp: input.xp + recoveryXp,
      nodeOutcome: 'repaired',
    };
  }

  // Modo Desafío sin escudo protector activo
  const nextShields = Math.max(0, input.shields - 1);
  const depleted = nextShields === 0;
  const isFinalNode = input.currentIndex >= input.totalStages - 1;
  const recoveryXp = depleted ? 0 : 25;

  return {
    canAdvance: !depleted,
    isGameOver: depleted,
    isVictoryOnAdvance: !depleted && isFinalNode,
    nextShields,
    shieldConsumed: true,
    shieldGuardUsed: false,
    nextStreak: 0,
    nextMaxStreak: input.maxStreak,
    xpEarned: recoveryXp,
    nextXp: input.xp + recoveryXp,
    nodeOutcome: depleted ? 'blocked' : 'repaired',
  };
}

export function getGameHistory(userId: string): GameRunHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGameRun(userId: string, entry: GameRunHistoryEntry): GameRunHistoryEntry[] {
  const existing = getGameHistory(userId);
  const updated = [entry, ...existing].slice(0, 30);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(updated));
    } catch {
      // Ignorar restricciones de almacenamiento privado
    }
  }
  return updated;
}

export function computeGameCareerStats(history: GameRunHistoryEntry[]): {
  totalRuns: number;
  victories: number;
  bestXp: number;
  totalStationsConquered: number;
} {
  let victories = 0;
  let bestXp = 0;
  let totalStationsConquered = 0;

  for (const run of history) {
    if (run.completedVictory) victories += 1;
    if (run.xp > bestXp) bestXp = run.xp;
    totalStationsConquered += run.conqueredCount;
  }

  return {
    totalRuns: history.length,
    victories,
    bestXp,
    totalStationsConquered,
  };
}
