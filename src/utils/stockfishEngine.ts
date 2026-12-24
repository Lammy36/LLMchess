import type { LegalMove, PieceType, Square, StockfishStrengthId } from '../game/types';

export interface StockfishPreset {
  id: StockfishStrengthId;
  label: string;
  description: string;
  skillLevel: number;
  moveTimeMs: number;
  depth: number;
}

export const STOCKFISH_PRESETS: StockfishPreset[] = [
  { id: 'club', label: 'Club', description: 'Skill 5 · fast casual play', skillLevel: 5, moveTimeMs: 250, depth: 8 },
  { id: 'strong', label: 'Strong', description: 'Skill 10 · solid tactical play', skillLevel: 10, moveTimeMs: 400, depth: 11 },
  { id: 'master', label: 'Master', description: 'Skill 15 · sharp positional play', skillLevel: 15, moveTimeMs: 600, depth: 14 },
  { id: 'max', label: 'Max', description: 'Skill 20 · full engine strength', skillLevel: 20, moveTimeMs: 900, depth: 17 },
];

export function getStockfishPreset(id: StockfishStrengthId): StockfishPreset {
  return STOCKFISH_PRESETS.find((p) => p.id === id) || STOCKFISH_PRESETS[2];
}

export interface ParsedUciMove {
  from: Square;
  to: Square;
  promotion?: PieceType;
}

export function parseUciMove(raw: string): ParsedUciMove | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '(none)' || trimmed === '0000') return null;
  const match = trimmed.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) return null;
  return {
    from: match[1],
    to: match[2],
    promotion: match[3] as PieceType | undefined,
  };
}

export function findLegalMoveForUci(legalMoves: LegalMove[], uci: string): LegalMove | null {
  const parsed = parseUciMove(uci);
  if (!parsed) return null;
  const matches = legalMoves.filter((m) => m.from === parsed.from && m.to === parsed.to);
  if (matches.length === 0) return null;
  if (parsed.promotion) {
    return matches.find((m) => m.promotion === parsed.promotion) || matches[0];
  }
  return matches.find((m) => !m.promotion || m.promotion === 'q') || matches[0];
}

const CAPTURE_VALUE: Record<PieceType, number> = {
  k: 1000,
  q: 90,
  r: 50,
  b: 32,
  n: 30,
  p: 10,
};

/**
 * Safe deterministic fallback if Stockfish rejects an unusual board state
 * (for example, extra pieces or an already-exposed king).
 */
export function pickFallbackLegalMove(legalMoves: LegalMove[]): LegalMove | null {
  if (legalMoves.length === 0) return null;
  let best = legalMoves[0];
  let bestScore = -Infinity;

  for (const m of legalMoves) {
    let score = 0;
    if (m.captured) {
      score += CAPTURE_VALUE[m.captured.type] - CAPTURE_VALUE[m.piece.type] * 0.1;
    }
    if (m.promotion === 'q') score += 80;
    if (m.san.endsWith('#')) score += 10000;
    else if (m.san.endsWith('+')) score += 15;
    if (m.isCastling) score += 8;
    if (['d4', 'e4', 'd5', 'e5'].includes(m.to)) score += 4;

    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

const WORKER_SCRIPT_PATH = '/stockfish/stockfish-19-lite-single.js';

export interface StockfishMoveResult {
  uci: string | null;
  evalCp?: number;
  mateIn?: number;
  usedFallback?: boolean;
  source?: 'api' | 'local' | 'lichess' | 'fallback';
}

export async function fetchStockfishApiBestMove(
  fen: string,
  strengthId: StockfishStrengthId,
  signal?: AbortSignal
): Promise<StockfishMoveResult> {
  const preset = getStockfishPreset(strengthId);
  const apiDepth =
    preset.id === 'club' ? 6 : preset.id === 'strong' ? 10 : preset.id === 'master' ? 13 : 15;

  try {
    const res = await fetch('/api/stockfish/bestmove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth: apiDepth }),
      signal,
    });
    if (!res.ok) {
      return { uci: null, usedFallback: true, source: 'fallback' };
    }
    const data = (await res.json().catch(() => ({}))) as {
      uci?: string | null;
      evalCp?: number;
      mateIn?: number;
      source?: string;
    };
    if (typeof data.uci === 'string' && parseUciMove(data.uci)) {
      return {
        uci: data.uci.trim().toLowerCase(),
        evalCp: typeof data.evalCp === 'number' ? data.evalCp : undefined,
        mateIn: typeof data.mateIn === 'number' ? data.mateIn : undefined,
        source: data.source === 'lichess' ? 'lichess' : 'api',
      };
    }
    return { uci: null, usedFallback: true, source: 'fallback' };
  } catch {
    return { uci: null, usedFallback: true, source: 'fallback' };
  }
}

export class StockfishClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeResolve: ((result: StockfishMoveResult) => void) | null = null;
  private activeTimer: number | null = null;
  private disposed = false;
  private latestEvalCp: number | undefined;
  private latestMateIn: number | undefined;

  private ensureWorker(): Promise<void> {
    if (this.disposed) {
      return Promise.reject(new Error('Stockfish client disposed.'));
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(WORKER_SCRIPT_PATH);
        this.worker = worker;
        let sawUciOk = false;
        let settled = false;

        const initTimer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            this.readyPromise = null;
            reject(new Error('Stockfish engine timed out while initializing.'));
          }
        }, 12_000);

        worker.onmessage = (event: MessageEvent) => {
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (!line) return;

          if (!settled) {
            if (line === 'uciok') {
              sawUciOk = true;
              worker.postMessage('isready');
            } else if (line === 'readyok' && sawUciOk) {
              settled = true;
              window.clearTimeout(initTimer);
              resolve();
            }
            return;
          }

          if (line.startsWith('info ')) {
            const cpMatch = line.match(/\bscore cp (-?\d+)\b/);
            if (cpMatch) {
              this.latestEvalCp = parseInt(cpMatch[1], 10);
              this.latestMateIn = undefined;
            }
            const mateMatch = line.match(/\bscore mate (-?\d+)\b/);
            if (mateMatch) {
              this.latestMateIn = parseInt(mateMatch[1], 10);
              this.latestEvalCp = undefined;
            }
          }

          if (line.startsWith('bestmove ')) {
            const parts = line.split(/\s+/);
            const rawMove = parts[1] || '';
            this.finishActiveSearch({
              uci: rawMove && rawMove !== '(none)' ? rawMove : null,
              evalCp: this.latestEvalCp,
              mateIn: this.latestMateIn,
            });
          }
        };

        worker.onerror = () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(initTimer);
            this.readyPromise = null;
            reject(new Error('Could not load Stockfish WebAssembly worker.'));
          } else {
            this.finishActiveSearch({ uci: null, usedFallback: true });
          }
        };

        worker.postMessage('uci');
      } catch (err) {
        this.readyPromise = null;
        reject(err instanceof Error ? err : new Error('Web Workers are unavailable.'));
      }
    });

    return this.readyPromise;
  }

  private finishActiveSearch(result: StockfishMoveResult): void {
    if (this.activeTimer !== null) {
      window.clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    const resolve = this.activeResolve;
    this.activeResolve = null;
    if (resolve) resolve(result);
  }

  public stop(): void {
    if (this.activeResolve) {
      try {
        this.worker?.postMessage('stop');
      } catch {
        // Ignore postMessage failure on closed worker
      }
      this.finishActiveSearch({ uci: null });
    }
  }

  public async findBestMove(fen: string, strengthId: StockfishStrengthId): Promise<StockfishMoveResult> {
    this.stop();
    const preset = getStockfishPreset(strengthId);

    try {
      await this.ensureWorker();
    } catch {
      return { uci: null, usedFallback: true };
    }

    if (this.disposed || !this.worker) {
      return { uci: null };
    }

    this.latestEvalCp = undefined;
    this.latestMateIn = undefined;

    return new Promise<StockfishMoveResult>((resolve) => {
      this.activeResolve = resolve;
      this.activeTimer = window.setTimeout(() => {
        try {
          this.worker?.postMessage('stop');
        } catch {
          // Ignore
        }
        this.finishActiveSearch({ uci: null, usedFallback: true });
      }, preset.moveTimeMs + 4000);

      try {
        this.worker!.postMessage(`setoption name Skill Level value ${preset.skillLevel}`);
        this.worker!.postMessage(`position fen ${fen}`);
        this.worker!.postMessage(`go movetime ${preset.moveTimeMs} depth ${preset.depth}`);
      } catch {
        this.finishActiveSearch({ uci: null, usedFallback: true });
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // Ignore
      }
      this.worker = null;
    }
    this.readyPromise = null;
  }
}
