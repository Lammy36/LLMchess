import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnimationSpeed,
  Board,
  BoardArrow,
  BoardTheme,
  Color,
  LegalMove,
  MoveRating,
  MoveRecord,
  Piece,
  PieceType,
  Square,
} from '../game/types';
import { coordsToSquare, FILES, findKing, isInCheck, RANKS, squareToCoords } from '../game/engine';
import { ANIMATION_SPEEDS } from '../game/validation';
import { ChessPiece } from './ChessPiece';
import { MoveRatingBadge } from './MoveRatingBadge';

interface ChessBoardProps {
  board: Board;
  theme: BoardTheme;
  flipped: boolean;
  turn: Color;
  playerColor: Color;
  interactive: boolean;
  lastMoveFrom: Square | null;
  lastMoveTo: Square | null;
  lastMoveRecord: MoveRecord | null;
  legalMoves: LegalMove[];
  selectedSquare: Square | null;
  animationSpeed: AnimationSpeed;
  showCoordinates: boolean;
  showMoveRatings?: boolean;
  moveRating?: MoveRating | null;
  laseredSquare?: Square | null;
  laserEffectType?: 'scorch' | 'heal';
  onSelectSquare: (square: Square | null) => void;
  onAttemptMove: (from: Square, to: Square, promotion?: PieceType) => void;
}

interface DragState {
  from: Square;
  pieceColor: Color;
  pieceType: PieceType;
  clientX: number;
  clientY: number;
  size: number;
  tiltDeg: number;
}

interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

interface ActiveGlide {
  id: string;
  piece: Piece;
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  started: boolean;
}

interface CaptureEffect {
  id: string;
  piece: Piece;
  row: number;
  col: number;
}

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const ARROW_COLORS: Record<BoardArrow['color'], string> = {
  green: 'rgba(130, 189, 68, 0.84)',
  amber: 'rgba(245, 166, 35, 0.84)',
  red: 'rgba(235, 87, 87, 0.84)',
};

const HIGHLIGHT_COLORS: Record<BoardArrow['color'], string> = {
  green: 'rgba(130, 189, 68, 0.45)',
  amber: 'rgba(245, 166, 35, 0.45)',
  red: 'rgba(235, 87, 87, 0.5)',
};

function toVisualCoords(row: number, col: number, flipped: boolean): { vRow: number; vCol: number } {
  return {
    vRow: flipped ? 7 - row : row,
    vCol: flipped ? 7 - col : col,
  };
}

export function ChessBoard({
  board,
  theme,
  flipped,
  turn,
  playerColor,
  interactive,
  lastMoveFrom,
  lastMoveTo,
  lastMoveRecord,
  legalMoves,
  selectedSquare,
  animationSpeed,
  showCoordinates,
  showMoveRatings = false,
  moveRating = null,
  laseredSquare = null,
  laserEffectType = 'scorch',
  onSelectSquare,
  onAttemptMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{
    from: Square;
    pieceColor: Color;
    pieceType: PieceType;
    startX: number;
    startY: number;
    lastX: number;
    size: number;
    dragged: boolean;
  } | null>(null);
  const rightDragRef = useRef<{ from: Square; color: BoardArrow['color'] } | null>(null);
  const suppressClickRef = useRef(false);
  const lastAnimatedKeyRef = useRef<string>('');
  const prevFlippedRef = useRef<boolean>(flipped);
  const prevHistoryPresentRef = useRef<boolean>(Boolean(lastMoveRecord));

  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverSquare, setHoverSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [glides, setGlides] = useState<ActiveGlide[]>([]);
  const [arrivingSquare, setArrivingSquare] = useState<Square | null>(null);
  const [landedSquare, setLandedSquare] = useState<Square | null>(null);
  const [promoSquare, setPromoSquare] = useState<Square | null>(null);
  const [captures, setCaptures] = useState<CaptureEffect[]>([]);
  const [impactSquare, setImpactSquare] = useState<Square | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [boardThump, setBoardThump] = useState(false);
  const [kingShakeKey, setKingShakeKey] = useState(0);
  const [dealActive, setDealActive] = useState(true);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [highlights, setHighlights] = useState<Record<Square, BoardArrow['color']>>({});
  const [flipAnimating, setFlipAnimating] = useState(false);

  const animDurationMs = useMemo(
    () => ANIMATION_SPEEDS.find((s) => s.id === animationSpeed)?.durationMs ?? 240,
    [animationSpeed]
  );

  // Subtle board flip animation
  useEffect(() => {
    if (prevFlippedRef.current !== flipped) {
      prevFlippedRef.current = flipped;
      if (animDurationMs > 0) {
        setFlipAnimating(true);
        const t = window.setTimeout(() => setFlipAnimating(false), 260);
        return () => window.clearTimeout(t);
      }
    }
  }, [flipped, animDurationMs]);

  // Clear tactical arrows when a new move plays
  useEffect(() => {
    setArrows([]);
    setHighlights({});
  }, [lastMoveRecord?.ply]);

  // Trigger staggered piece deal-in on initial load or when starting a fresh game
  useEffect(() => {
    const hadMove = prevHistoryPresentRef.current;
    prevHistoryPresentRef.current = Boolean(lastMoveRecord);
    if (!lastMoveRecord && (dealActive || hadMove)) {
      if (animDurationMs === 0) {
        setDealActive(false);
        return;
      }
      setDealActive(true);
      const t = window.setTimeout(() => setDealActive(false), 560);
      return () => window.clearTimeout(t);
    }
  }, [lastMoveRecord, animDurationMs]);

  // Trigger smooth piece glide / capture fade / arrival / thump / check shake / promo glow
  useEffect(() => {
    if (!lastMoveRecord) {
      lastAnimatedKeyRef.current = '';
      setGlides([]);
      setCaptures([]);
      setArrivingSquare(null);
      setLandedSquare(null);
      setPromoSquare(null);
      setImpactSquare(null);
      setBoardThump(false);
      return;
    }

    const animKey = `${lastMoveRecord.ply}-${lastMoveRecord.from || 'none'}-${lastMoveRecord.to}-${lastMoveRecord.san}`;
    if (animKey === lastAnimatedKeyRef.current) return;
    lastAnimatedKeyRef.current = animKey;

    if (animDurationMs === 0) return;

    const toCoords = squareToCoords(lastMoveRecord.to);
    if (!toCoords) return;

    const landedPiece = board[toCoords.row][toCoords.col];
    const nextGlides: ActiveGlide[] = [];
    const nextCaptures: CaptureEffect[] = [];

    if (lastMoveRecord.from && landedPiece) {
      const fromCoords = squareToCoords(lastMoveRecord.from);
      if (fromCoords) {
        nextGlides.push({
          id: `${animKey}-main`,
          piece: landedPiece,
          fromRow: fromCoords.row,
          fromCol: fromCoords.col,
          toRow: toCoords.row,
          toCol: toCoords.col,
          started: false,
        });

        // Double-glide rook seamlessly on castling moves
        if (lastMoveRecord.isCastling) {
          const homeRow = lastMoveRecord.color === 'w' ? 7 : 0;
          const isKingside = toCoords.col === 6;
          const rookFromCol = isKingside ? 7 : 0;
          const rookToCol = isKingside ? 5 : 3;
          const rookPiece = board[homeRow][rookToCol];
          if (rookPiece && rookPiece.type === 'r') {
            nextGlides.push({
              id: `${animKey}-rook`,
              piece: rookPiece,
              fromRow: homeRow,
              fromCol: rookFromCol,
              toRow: homeRow,
              toCol: rookToCol,
              started: false,
            });
          }
        }
      }
    } else if (!lastMoveRecord.from && landedPiece) {
      // Soft scale-in materialization for pieces entering directly
      setArrivingSquare(lastMoveRecord.to);
    }

    setFlashKey((k) => k + 1);

    if (lastMoveRecord.inCheck) {
      setKingShakeKey((k) => k + 1);
    }

    const isPromotion = Boolean(lastMoveRecord.san && lastMoveRecord.san.includes('='));
    if (isPromotion) {
      setPromoSquare(lastMoveRecord.to);
    }

    if (lastMoveRecord.captured) {
      nextCaptures.push({
        id: `${animKey}-cap`,
        piece: lastMoveRecord.captured,
        row: toCoords.row,
        col: toCoords.col,
      });
      setImpactSquare(lastMoveRecord.to);
      setBoardThump(true);
    }

    if (nextGlides.length > 0) {
      setGlides(nextGlides);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGlides((prev) =>
            prev.map((g) => (g.id.startsWith(animKey) ? { ...g, started: true } : g))
          );
        });
      });

      const endTimer = window.setTimeout(() => {
        setGlides((prev) => prev.filter((g) => !g.id.startsWith(animKey)));
        setLandedSquare(lastMoveRecord.to);
      }, animDurationMs + 20);

      const landTimer = window.setTimeout(() => {
        setLandedSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
      }, animDurationMs + 210);

      if (nextCaptures.length > 0) {
        setCaptures(nextCaptures);
      }

      const capTimer = window.setTimeout(() => {
        setCaptures((prev) => prev.filter((c) => !c.id.startsWith(animKey)));
        setImpactSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
        setBoardThump(false);
      }, Math.max(300, animDurationMs + 140));

      const promoTimer = isPromotion
        ? window.setTimeout(() => {
            setPromoSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
          }, 680)
        : null;

      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(endTimer);
        window.clearTimeout(landTimer);
        window.clearTimeout(capTimer);
        if (promoTimer !== null) window.clearTimeout(promoTimer);
      };
    }

    if (nextCaptures.length > 0) {
      setCaptures(nextCaptures);
    }

    const arriveTimer = window.setTimeout(() => {
      setArrivingSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
      setCaptures((prev) => prev.filter((c) => !c.id.startsWith(animKey)));
      setImpactSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
      setPromoSquare((cur) => (cur === lastMoveRecord.to ? null : cur));
      setBoardThump(false);
    }, Math.max(300, animDurationMs + 140));

    return () => window.clearTimeout(arriveTimer);
  }, [lastMoveRecord, board, animDurationMs]);

  const inCheckColor: Color | null = isInCheck(board, turn) ? turn : null;
  const checkedKingCoords = inCheckColor ? findKing(board, inCheckColor) : null;
  const checkedSquare = checkedKingCoords
    ? coordsToSquare(checkedKingCoords.row, checkedKingCoords.col)
    : null;

  const hiddenTargetSquares = useMemo(() => {
    const set = new Set<Square>();
    for (const g of glides) {
      set.add(coordsToSquare(g.toRow, g.toCol));
    }
    return set;
  }, [glides]);

  const selectedTargets = useMemo(() => {
    const map = new Map<Square, LegalMove[]>();
    if (!selectedSquare) return map;
    for (const m of legalMoves) {
      if (m.from === selectedSquare) {
        const list = map.get(m.to) || [];
        list.push(m);
        map.set(m.to, list);
      }
    }
    return map;
  }, [selectedSquare, legalMoves]);

  const squareFromClientPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    const visCol = Math.min(7, Math.max(0, Math.floor(relX * 8)));
    const visRow = Math.min(7, Math.max(0, Math.floor(relY * 8)));
    const row = flipped ? 7 - visRow : visRow;
    const col = flipped ? 7 - visCol : visCol;
    return coordsToSquare(row, col);
  };

  const triggerMoveOrPromotion = (from: Square, to: Square) => {
    const matching = legalMoves.filter((m) => m.from === from && m.to === to);
    if (matching.length === 0) return;
    if (matching.some((m) => m.promotion)) {
      setPendingPromotion({ from, to, color: matching[0].piece.color });
      return;
    }
    onAttemptMove(from, to);
  };

  const handlersRef = useRef<{
    legalMoves: LegalMove[];
    squareFromClientPoint: (x: number, y: number) => Square | null;
    triggerMoveOrPromotion: (from: Square, to: Square) => void;
    onSelectSquare: (sq: Square | null) => void;
  }>({
    legalMoves,
    squareFromClientPoint,
    triggerMoveOrPromotion,
    onSelectSquare,
  });
  handlersRef.current = {
    legalMoves,
    squareFromClientPoint,
    triggerMoveOrPromotion,
    onSelectSquare,
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const pending = pointerDownRef.current;
      if (!pending) return;

      const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
      const dx = e.clientX - pending.lastX;
      pending.lastX = e.clientX;
      const tiltDeg = Math.max(-10, Math.min(10, dx * 0.55));

      if (!pending.dragged && dist >= 4) {
        pending.dragged = true;
        handlersRef.current.onSelectSquare(pending.from);
        setDrag({
          from: pending.from,
          pieceColor: pending.pieceColor,
          pieceType: pending.pieceType,
          clientX: e.clientX,
          clientY: e.clientY,
          size: pending.size,
          tiltDeg,
        });
      } else if (pending.dragged) {
        setDrag((prev) =>
          prev
            ? {
                ...prev,
                clientX: e.clientX,
                clientY: e.clientY,
                tiltDeg: prev.tiltDeg * 0.65 + tiltDeg * 0.35,
              }
            : null
        );
      }

      if (pending.dragged) {
        setHoverSquare(handlersRef.current.squareFromClientPoint(e.clientX, e.clientY));
      }
    };

    const handleUp = (e: PointerEvent) => {
      // Finish right-click arrow drawing
      const rightDrag = rightDragRef.current;
      if (rightDrag && e.button === 2) {
        rightDragRef.current = null;
        const targetSq = handlersRef.current.squareFromClientPoint(e.clientX, e.clientY);
        if (!targetSq) return;
        if (targetSq === rightDrag.from) {
          setHighlights((prev) => {
            const next = { ...prev };
            if (next[targetSq] === rightDrag.color) {
              delete next[targetSq];
            } else {
              next[targetSq] = rightDrag.color;
            }
            return next;
          });
        } else {
          setArrows((prev) => {
            const exists = prev.findIndex(
              (a) => a.from === rightDrag.from && a.to === targetSq && a.color === rightDrag.color
            );
            if (exists >= 0) {
              return prev.filter((_, idx) => idx !== exists);
            }
            return [...prev.filter((a) => !(a.from === rightDrag.from && a.to === targetSq)), {
              from: rightDrag.from,
              to: targetSq,
              color: rightDrag.color,
            }];
          });
        }
        return;
      }

      const pending = pointerDownRef.current;
      if (!pending) return;
      pointerDownRef.current = null;

      if (pending.dragged) {
        suppressClickRef.current = true;
        const targetSq = handlersRef.current.squareFromClientPoint(e.clientX, e.clientY);
        const fromSq = pending.from;
        setDrag(null);
        setHoverSquare(null);
        if (targetSq && targetSq !== fromSq) {
          const isLegalTarget = handlersRef.current.legalMoves.some(
            (m) => m.from === fromSq && m.to === targetSq
          );
          if (isLegalTarget) {
            handlersRef.current.triggerMoveOrPromotion(fromSq, targetSq);
          }
        }
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, []);

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div
      className={`relative w-full aspect-square select-none ${
        flipAnimating ? 'anim-board-flip' : boardThump ? 'anim-board-thump' : ''
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={boardRef}
        role="grid"
        aria-label="Chessboard"
        data-testid="chessboard"
        className="grid grid-cols-8 grid-rows-8 w-full h-full rounded-[4px] overflow-hidden shadow-[0_14px_38px_rgba(0,0,0,0.52),0_0_0_1px_rgba(0,0,0,0.35)]"
      >
        {rows.map((rowIdx, visRow) =>
          cols.map((colIdx, visCol) => {
            const sq = coordsToSquare(rowIdx, colIdx);
            const piece = board[rowIdx][colIdx];
            const isLight = (rowIdx + colIdx) % 2 === 0;
            const isSelected = selectedSquare === sq;
            const isLastMove = lastMoveFrom === sq || lastMoveTo === sq;
            const isHovered = drag && hoverSquare === sq;
            const targetMoves = selectedTargets.get(sq);
            const isLegalTarget = Boolean(targetMoves && targetMoves.length > 0);
            const isCaptureTarget =
              isLegalTarget && (Boolean(piece) || targetMoves!.some((m) => m.isEnPassant));
            const isCheckedKing = checkedSquare === sq;
            const isDraggingSource = drag?.from === sq;
            const isHiddenDuringGlide = hiddenTargetSquares.has(sq);
            const isArriving = arrivingSquare === sq;
            const isLanded = landedSquare === sq;
            const isPromo = promoSquare === sq;
            const hasImpact = impactSquare === sq;
            const highlightColor = highlights[sq];
            const isMovableOwnPiece =
              interactive && !pendingPromotion && Boolean(piece && piece.color === turn && turn === playerColor);
            const dealDelayMs = dealActive ? Math.min(200, (7 - visRow) * 18 + visCol * 8) : 0;

            let bgColor = isLight ? theme.light : theme.dark;
            if (isSelected) {
              bgColor = isLight ? theme.selectedLight : theme.selectedDark;
            } else if (isLastMove) {
              bgColor = isLight ? theme.lastMoveLight : theme.lastMoveDark;
            }

            const labelColor = isLight ? theme.lightLabel : theme.darkLabel;
            const pieceLabel = piece
              ? `, ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`
              : '';

            return (
              <button
                key={sq}
                type="button"
                role="gridcell"
                data-square={sq}
                data-piece={piece ? `${piece.color}${piece.type}` : ''}
                aria-label={`${sq}${pieceLabel}${isLegalTarget ? ', legal move' : ''}`}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  // Left-click clears user arrows/highlights
                  if (arrows.length > 0 || Object.keys(highlights).length > 0) {
                    setArrows([]);
                    setHighlights({});
                  }
                  if (!interactive || pendingPromotion) return;
                  if (selectedSquare && selectedTargets.has(sq)) {
                    triggerMoveOrPromotion(selectedSquare, sq);
                    return;
                  }
                  if (piece && piece.color === turn && turn === playerColor) {
                    onSelectSquare(selectedSquare === sq ? null : sq);
                  } else {
                    onSelectSquare(null);
                  }
                }}
                onPointerDown={(e) => {
                  if (e.button === 2) {
                    const color: BoardArrow['color'] = e.shiftKey
                      ? 'red'
                      : e.altKey
                        ? 'amber'
                        : 'green';
                    rightDragRef.current = { from: sq, color };
                    return;
                  }
                  if (!interactive || pendingPromotion || e.button !== 0) return;
                  if (!piece || piece.color !== turn || turn !== playerColor) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  pointerDownRef.current = {
                    from: sq,
                    pieceColor: piece.color,
                    pieceType: piece.type,
                    startX: e.clientX,
                    startY: e.clientY,
                    lastX: e.clientX,
                    size: rect.width,
                    dragged: false,
                  };
                }}
                className="group relative flex items-center justify-center p-0 border-0 outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#81b64c] touch-none transition-colors duration-150"
                style={{ backgroundColor: bgColor }}
              >
                {/* Soft flash settle on newly highlighted last-move squares */}
                {isLastMove && animDurationMs > 0 && (
                  <span
                    key={`flash-${flashKey}-${sq}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-white/45 anim-square-flash"
                  />
                )}

                {/* Right-click tactical highlight */}
                {highlightColor && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: HIGHLIGHT_COLORS[highlightColor] }}
                  />
                )}

                {/* Breathing check glow */}
                {isCheckedKing && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 anim-check-breathe"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(235,64,52,0.96) 0%, rgba(215,38,30,0.68) 42%, rgba(215,38,30,0) 76%)',
                    }}
                  />
                )}

                {/* Golden promotion celebration burst */}
                {isPromo && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[-6%] rounded-full border-2 border-[#f8d35e] anim-promo-glow z-10"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(248,211,94,0.52) 0%, rgba(248,211,94,0) 70%)',
                    }}
                  />
                )}

                {/* Double capture shockwave ripples */}
                {hasImpact && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[8%] rounded-full border-2 border-white/85 anim-impact-ripple z-10"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[22%] rounded-full border-2 border-[#f8d35e]/80 anim-impact-ripple-inner z-10"
                    />
                  </>
                )}

                {/* Drag hover ring */}
                {isHovered && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-white/85 z-20 transition-opacity duration-100"
                  />
                )}

                {/* Coordinates */}
                {showCoordinates && visCol === 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[2%] left-[5%] text-[clamp(8px,1.1vw,12px)] font-bold leading-none font-sans"
                    style={{ color: isLastMove || isSelected ? '#4c5222' : labelColor }}
                  >
                    {RANKS[rowIdx]}
                  </span>
                )}
                {showCoordinates && visRow === 7 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-[2%] right-[5%] text-[clamp(8px,1.1vw,12px)] font-bold leading-none font-sans"
                    style={{ color: isLastMove || isSelected ? '#4c5222' : labelColor }}
                  >
                    {FILES[colIdx]}
                  </span>
                )}

                {/* Piece (92% commanding Chess.com Neo framing) */}
                {piece && (
                  <span
                    key={isCheckedKing ? `king-${kingShakeKey}` : undefined}
                    className={`pointer-events-none w-[92%] h-[92%] flex items-center justify-center z-[5] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isDraggingSource
                        ? 'opacity-20 scale-95'
                        : isHiddenDuringGlide
                          ? 'opacity-0'
                          : 'opacity-100'
                    } ${
                      isSelected && !isDraggingSource
                        ? 'anim-selected-float'
                        : isMovableOwnPiece && !isDraggingSource
                          ? 'group-hover:-translate-y-[2.5%] group-hover:scale-[1.035]'
                          : ''
                    } ${
                      isArriving
                        ? 'anim-piece-arrive'
                        : isLanded
                          ? 'anim-piece-land'
                          : isCheckedKing && kingShakeKey > 0 && animDurationMs > 0
                            ? 'anim-king-shake'
                            : dealActive && animDurationMs > 0
                              ? 'anim-piece-deal'
                              : ''
                    }`}
                    style={
                      dealActive && animDurationMs > 0
                        ? { animationDelay: `${dealDelayMs}ms` }
                        : undefined
                    }
                  >
                    <ChessPiece color={piece.color} type={piece.type} />
                  </span>
                )}

                {/* Legal move dot / capture ring with pop-in animation */}
                {isLegalTarget && !isCaptureTarget && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute w-[30%] h-[30%] rounded-full bg-black/20 anim-dot-pop z-10"
                  />
                )}
                {isCaptureTarget && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[6%] rounded-full border-[5px] border-black/20 anim-ring-pop z-10"
                  />
                )}

                {/* Optional Move Rating Badge (Chess.com corner stamp) */}
                {showMoveRatings && moveRating && lastMoveTo === sq && !isHiddenDuringGlide && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[2%] right-[2%] z-20 anim-badge-pop flex items-center justify-center w-full h-full"
                    style={{ alignItems: 'flex-start', justifyContent: 'flex-end' }}
                  >
                    <MoveRatingBadge rating={moveRating} size="board" />
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Capture dissipation layer */}
      {captures.map((cap) => {
        const { vRow, vCol } = toVisualCoords(cap.row, cap.col, flipped);
        return (
          <div
            key={cap.id}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-[12.5%] h-[12.5%] flex items-center justify-center z-15"
            style={{
              transform: `translate3d(${vCol * 100}%, ${vRow * 100}%, 0)`,
            }}
          >
            <div className="w-[92%] h-[92%] anim-capture-fade">
              <ChessPiece color={cap.piece.color} type={cap.piece.type} />
            </div>
          </div>
        );
      })}

      {/* Scorched crater or consecrated divine heal overlay after laser eyes hit */}
      {laseredSquare && (() => {
        const sc = squareToCoords(laseredSquare);
        if (!sc) return null;
        const sv = toVisualCoords(sc.row, sc.col, flipped);
        const isHeal = laserEffectType === 'heal';
        return (
          <div
            key={`laser-fx-${laseredSquare}-${laserEffectType}`}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-[12.5%] h-[12.5%] z-20"
            style={{
              transform: `translate3d(${sv.vCol * 100}%, ${sv.vRow * 100}%, 0)`,
            }}
          >
            <div className={`w-full h-full relative ${isHeal ? 'anim-laser-heal-sigil' : 'anim-laser-scorch'}`}>
              <div
                className="w-full h-full"
                style={{
                  background: isHeal
                    ? 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(254,240,138,0.88) 25%, rgba(74,222,128,0.7) 55%, rgba(0,0,0,0) 95%)'
                    : 'radial-gradient(circle, rgba(255,244,190,0.92) 0%, rgba(255,95,30,0.82) 26%, rgba(16,6,6,0.92) 60%, rgba(0,0,0,0) 96%)',
                }}
              />
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full"
                aria-hidden="true"
              >
                {isHeal ? (
                  <g stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
                    {/* Golden Crown of Resurrection */}
                    <path d="M22 65 L22 42 L38 52 L50 30 L62 52 L78 42 L78 65 Z" fill="rgba(250,204,21,0.28)" stroke="#fef08a" strokeWidth="2.2" />
                    <circle cx="22" cy="38" r="3.2" fill="#ffffff" stroke="#facc15" strokeWidth="1.5" />
                    <circle cx="50" cy="26" r="3.6" fill="#ffffff" stroke="#facc15" strokeWidth="1.5" />
                    <circle cx="78" cy="38" r="3.2" fill="#ffffff" stroke="#facc15" strokeWidth="1.5" />
                    {/* Radiant halo rings */}
                    <circle cx="50" cy="50" r="42" stroke="#4ade80" strokeWidth="1.8" strokeDasharray="6 4" opacity="0.9" />
                  </g>
                ) : (
                  <g stroke="#ffb347" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.9">
                    <path d="M50 50 L36 30 L24 22" />
                    <path d="M50 50 L68 34 L82 26" />
                    <path d="M50 50 L72 62 L86 74" />
                    <path d="M50 50 L30 66 L16 78" />
                    <path d="M50 50 L50 22 L44 10" />
                    <path d="M50 50 L48 76 L54 90" />
                  </g>
                )}
              </svg>
            </div>
          </div>
        );
      })()}

      {/* Smooth piece glide overlay layer with mid-flight arc lift & synchronized castling */}
      {glides.map((g) => {
        const start = toVisualCoords(g.fromRow, g.fromCol, flipped);
        const end = toVisualCoords(g.toRow, g.toCol, flipped);
        const curCol = g.started ? end.vCol : start.vCol;
        const curRow = g.started ? end.vRow : start.vRow;
        return (
          <div
            key={g.id}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 w-[12.5%] h-[12.5%] flex items-center justify-center z-20 piece-motion"
            style={{
              transform: `translate3d(${curCol * 100}%, ${curRow * 100}%, 0)`,
              transitionProperty: 'transform',
              transitionDuration: `${animDurationMs}ms`,
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div
              className="w-[92%] h-[92%] anim-glide-lift"
              style={{ ['--glide-ms' as string]: `${animDurationMs}ms` }}
            >
              <ChessPiece color={g.piece.color} type={g.piece.type} />
            </div>
          </div>
        );
      })}

      {/* Right-click tactical arrows overlay */}
      {arrows.length > 0 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 w-full h-full z-25"
        >
          <defs>
            {(['green', 'amber', 'red'] as const).map((colorKey) => (
              <marker
                key={colorKey}
                id={`arrow-head-${colorKey}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.8"
                refY="2.1"
                orient="auto"
              >
                <path d="M 0 0 L 4.2 2.1 L 0 4.2 Z" fill={ARROW_COLORS[colorKey]} />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow) => {
            const f = squareToCoords(arrow.from);
            const t = squareToCoords(arrow.to);
            if (!f || !t) return null;
            const fv = toVisualCoords(f.row, f.col, flipped);
            const tv = toVisualCoords(t.row, t.col, flipped);
            const x1 = fv.vCol * 100 + 50;
            const y1 = fv.vRow * 100 + 50;
            const x2 = tv.vCol * 100 + 50;
            const y2 = tv.vRow * 100 + 50;
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = 28;
            const ex = x2 - (dx / len) * shorten;
            const ey = y2 - (dy / len) * shorten;
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${arrow.color}`}
                x1={x1}
                y1={y1}
                x2={ex}
                y2={ey}
                stroke={ARROW_COLORS[arrow.color]}
                strokeWidth="16"
                strokeLinecap="round"
                markerEnd={`url(#arrow-head-${arrow.color})`}
                className="anim-ring-pop"
              />
            );
          })}
        </svg>
      )}

      {/* Dragged piece ghost with dynamic tilt velocity */}
      {drag && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-50"
          style={{
            width: drag.size * 1.18,
            height: drag.size * 1.18,
            left: drag.clientX - (drag.size * 1.18) / 2,
            top: drag.clientY - (drag.size * 1.18) / 2,
            transform: `rotate(${drag.tiltDeg}deg) scale(1.04)`,
            transition: 'transform 80ms ease-out',
            filter: 'drop-shadow(0 14px 18px rgba(0,0,0,0.48))',
          }}
        >
          <ChessPiece color={drag.pieceColor} type={drag.pieceType} />
        </div>
      )}

      {/* Promotion picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 rounded-[4px] anim-backdrop-fade"
          onClick={() => setPendingPromotion(null)}
        >
          <div
            role="dialog"
            aria-label="Choose promotion piece"
            className="flex flex-col gap-2 bg-[#262421] p-3.5 rounded-lg shadow-2xl border border-[#4a4640] anim-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-bold text-[#dedbd5] text-center">Promote pawn</div>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  aria-label={`Promote to ${PIECE_NAMES[pt]}`}
                  onClick={() => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    onAttemptMove(from, to, pt);
                  }}
                  className="w-14 h-14 p-1.5 rounded-md bg-[#34312d] hover:bg-[#494540] hover:-translate-y-1 hover:scale-108 active:scale-95 transition-all duration-150 flex items-center justify-center"
                >
                  <ChessPiece color={pendingPromotion.color} type={pt} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
