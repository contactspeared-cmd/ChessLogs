import { useRef, useState, useEffect } from 'react';
import { Chessboard } from 'react-chessboard';

export default function ChessboardView({
  position,
  onPieceDrop,
  boardOrientation = 'white',
  customArrows = [],
  customSquareStyles = {},
  isDraggable = true,
  lastMove = null,
  boardWidth,
}) {
  const containerRef = useRef(null);
  const [computedWidth, setComputedWidth] = useState(boardWidth || 320);
  const [selectedSquare, setSelectedSquare] = useState(null);

  useEffect(() => {
    if (boardWidth) {
      setComputedWidth(boardWidth);
      return undefined;
    }

    const el = containerRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      const styles = getComputedStyle(el);
      const padX =
        (parseFloat(styles.paddingLeft) || 0) +
        (parseFloat(styles.paddingRight) || 0);
      const available = Math.max(0, el.clientWidth - padX);
      const target = Math.max(160, Math.min(available, 580));
      setComputedWidth(target);
    };

    updateWidth();

    const observer = new ResizeObserver(() => updateWidth());
    observer.observe(el);
    window.addEventListener('resize', updateWidth);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [boardWidth]);

  const squareStyles = { ...customSquareStyles };
  if (lastMove?.from && lastMove?.to) {
    squareStyles[lastMove.from] = {
      backgroundColor: 'var(--highlight)',
      ...squareStyles[lastMove.from],
    };
    squareStyles[lastMove.to] = {
      backgroundColor: 'var(--highlight)',
      ...squareStyles[lastMove.to],
    };
  }

  if (selectedSquare) {
    squareStyles[selectedSquare] = {
      backgroundColor: 'var(--highlight)',
      boxShadow: 'inset 0 0 0 2px var(--primary)',
      ...squareStyles[selectedSquare],
    };
  }

  const formattedArrows = (customArrows || []).map((arr) => {
    if (Array.isArray(arr)) {
      return {
        startSquare: arr[0],
        endSquare: arr[1],
        color: arr[2] || 'var(--primary)',
      };
    }
    return arr;
  });

  const handlePieceDrop = ({ piece, sourceSquare, targetSquare }) => {
    setSelectedSquare(null);
    if (!targetSquare) return false;
    if (!onPieceDrop) return false;
    const pieceStr = typeof piece === 'string' ? piece : piece?.pieceType || '';
    const res = onPieceDrop(sourceSquare, targetSquare, pieceStr);
    return res !== false;
  };

  const handleSquareClick = ({ square, piece }) => {
    if (!isDraggable || !onPieceDrop) return;
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      const moved = onPieceDrop(selectedSquare, square);
      if (moved !== false) {
        setSelectedSquare(null);
        return;
      }
    }
    if (piece) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const chessboardOptions = {
    position,
    boardOrientation,
    allowDragging: isDraggable,
    onPieceDrop: handlePieceDrop,
    onSquareClick: handleSquareClick,
    arrows: formattedArrows,
    squareStyles,
    boardStyle: {
      width: '100%',
      height: '100%',
      borderRadius: '6px',
    },
    darkSquareStyle: { backgroundColor: 'var(--dark-square)' },
    lightSquareStyle: { backgroundColor: 'var(--light-square)' },
    animationDurationInMs: 200,
    clearArrowsOnPositionChange: false,
  };

  return (
    <div
      ref={containerRef}
      className="card w-full max-w-full overflow-hidden flex items-center justify-center p-2 bg-[var(--surface)]"
    >
      <div
        className="max-w-full"
        style={{ width: computedWidth, height: computedWidth }}
      >
        <Chessboard options={chessboardOptions} />
      </div>
    </div>
  );
}
