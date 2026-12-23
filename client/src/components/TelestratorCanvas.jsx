import { useEffect, useRef, useState, useCallback } from 'react';
import { STAGE_WIDTH, STAGE_HEIGHT } from '../lib/pitchCoords.js';
import {
  traceSmoothPath,
  distToSegment,
  getCurvedArrowControlPoint,
  pointInPolygon,
} from '../lib/smooth.js';

function drawArrowhead(ctx, tipX, tipY, angle, size, color) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size * 1.15, -size * 0.62);
  ctx.lineTo(-size * 0.82, 0);
  ctx.lineTo(-size * 1.15, size * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderStroke(ctx, stroke, isPreview = false) {
  if (!stroke) return;
  const color = stroke.color || '#facc15';
  const baseWidth = (stroke.width || 6) * 1.1;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = baseWidth;

  // Broadcast readability glow/shadow so strokes pop on grass & video alpha
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;

  const toX = (nx) => nx * STAGE_WIDTH;
  const toY = (ny) => ny * STAGE_HEIGHT;

  if (stroke.type === 'pen') {
    const pts = (stroke.points || []).map((p) => ({ x: toX(p.x), y: toY(p.y) }));
    traceSmoothPath(ctx, pts);
  } else if (stroke.type === 'arrow' && stroke.start && stroke.end) {
    const sx = toX(stroke.start.x);
    const sy = toY(stroke.start.y);
    const ex = toX(stroke.end.x);
    const ey = toY(stroke.end.y);
    const angle = Math.atan2(ey - sy, ex - sx);
    const headSize = Math.max(20, baseWidth * 3.4);
    const len = Math.hypot(ex - sx, ey - sy);
    if (len > 10) {
      const stopX = ex - Math.cos(angle) * (headSize * 0.65);
      const stopY = ey - Math.sin(angle) * (headSize * 0.65);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(stopX, stopY);
      ctx.stroke();
      drawArrowhead(ctx, ex, ey, angle, headSize, color);
    }
  } else if (stroke.type === 'curvedArrow' && stroke.start && stroke.end) {
    const start = { x: toX(stroke.start.x), y: toY(stroke.start.y) };
    const end = { x: toX(stroke.end.x), y: toY(stroke.end.y) };
    const len = Math.hypot(end.x - start.x, end.y - start.y);
    if (len > 12) {
      const bend = stroke.bend ?? 0.26;
      const cp = getCurvedArrowControlPoint(start, end, bend);
      const endAngle = Math.atan2(end.y - cp.y, end.x - cp.x);
      const headSize = Math.max(20, baseWidth * 3.4);
      const stopX = end.x - Math.cos(endAngle) * (headSize * 0.65);
      const stopY = end.y - Math.sin(endAngle) * (headSize * 0.65);

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(cp.x, cp.y, stopX, stopY);
      ctx.stroke();
      drawArrowhead(ctx, end.x, end.y, endAngle, headSize, color);
    }
  } else if (stroke.type === 'dashed' && stroke.start && stroke.end) {
    const sx = toX(stroke.start.x);
    const sy = toY(stroke.start.y);
    const ex = toX(stroke.end.x);
    const ey = toY(stroke.end.y);
    const angle = Math.atan2(ey - sy, ex - sx);
    const len = Math.hypot(ex - sx, ey - sy);
    if (len > 10) {
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      // Crisp end arrowhead (smaller broadcast chevron)
      const headSize = Math.max(16, baseWidth * 2.7);
      drawArrowhead(ctx, ex, ey, angle, headSize, color);
    }
  } else if (stroke.type === 'circle' && stroke.start && stroke.end) {
    const cx = toX(stroke.start.x);
    const cy = toY(stroke.start.y);
    const rx = Math.max(22, Math.abs(toX(stroke.end.x) - cx));
    const ry = Math.max(22, Math.abs(toY(stroke.end.y) - cy));
    const r = Math.hypot(toX(stroke.end.x) - cx, toY(stroke.end.y) - cy);
    const useEllipse = Math.abs(rx - ry) > 18 && !stroke.perfectCircle;
    const radX = useEllipse ? rx : Math.max(26, r);
    const radY = useEllipse ? ry : Math.max(26, r);

    // Translucent spotlight fill
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Outer glowing broadcast ring
    ctx.beginPath();
    ctx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle dashed inner ring
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = Math.max(2, baseWidth * 0.45);
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(8, radX - 10), Math.max(8, radY - 10), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (stroke.type === 'polygon' && Array.isArray(stroke.points) && stroke.points.length > 0) {
    const pts = stroke.points.map((p) => ({ x: toX(p.x), y: toY(p.y) }));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (!isPreview || stroke.closed) {
      ctx.closePath();
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.27;
      ctx.fill();
      ctx.restore();
    }
    ctx.setLineDash(isPreview ? [12, 10] : []);
    ctx.lineWidth = Math.max(3, baseWidth * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw corner anchors while building or closed
    if (isPreview) {
      pts.forEach((p, idx) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, idx === 0 ? 11 : 7, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? '#ffffff' : color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#070b14';
        ctx.stroke();
      });
    }
  }

  ctx.restore();
}

function hitTestStroke(stroke, nx, ny, tolerance = 0.024) {
  const px = nx * STAGE_WIDTH;
  const py = ny * STAGE_HEIGHT;
  const tol = tolerance * STAGE_WIDTH;

  if (stroke.type === 'pen' && stroke.points?.length) {
    for (let i = 0; i < stroke.points.length - 1; i++) {
      const a = stroke.points[i];
      const b = stroke.points[i + 1];
      if (distToSegment(px, py, a.x * STAGE_WIDTH, a.y * STAGE_HEIGHT, b.x * STAGE_WIDTH, b.y * STAGE_HEIGHT) < tol) {
        return true;
      }
    }
    return false;
  }

  if (['arrow', 'dashed'].includes(stroke.type) && stroke.start && stroke.end) {
    return (
      distToSegment(
        px,
        py,
        stroke.start.x * STAGE_WIDTH,
        stroke.start.y * STAGE_HEIGHT,
        stroke.end.x * STAGE_WIDTH,
        stroke.end.y * STAGE_HEIGHT
      ) < tol
    );
  }

  if (stroke.type === 'curvedArrow' && stroke.start && stroke.end) {
    const start = { x: stroke.start.x * STAGE_WIDTH, y: stroke.start.y * STAGE_HEIGHT };
    const end = { x: stroke.end.x * STAGE_WIDTH, y: stroke.end.y * STAGE_HEIGHT };
    const cp = getCurvedArrowControlPoint(start, end, stroke.bend ?? 0.26);
    for (let t = 0; t <= 1; t += 0.05) {
      const qx = (1 - t) * (1 - t) * start.x + 2 * (1 - t) * t * cp.x + t * t * end.x;
      const qy = (1 - t) * (1 - t) * start.y + 2 * (1 - t) * t * cp.y + t * t * end.y;
      if (Math.hypot(px - qx, py - qy) < tol) return true;
    }
    return false;
  }

  if (stroke.type === 'circle' && stroke.start && stroke.end) {
    const cx = stroke.start.x * STAGE_WIDTH;
    const cy = stroke.start.y * STAGE_HEIGHT;
    const r = Math.hypot((stroke.end.x - stroke.start.x) * STAGE_WIDTH, (stroke.end.y - stroke.start.y) * STAGE_HEIGHT);
    const d = Math.hypot(px - cx, py - cy);
    return Math.abs(d - Math.max(26, r)) < tol || d < Math.max(26, r);
  }

  if (stroke.type === 'polygon' && stroke.points?.length >= 3) {
    const pts = stroke.points.map((p) => ({ x: p.x * STAGE_WIDTH, y: p.y * STAGE_HEIGHT }));
    if (pointInPolygon(px, py, pts)) return true;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (distToSegment(px, py, a.x, a.y, b.x, b.y) < tol) return true;
    }
  }

  return false;
}

export default function TelestratorCanvas({
  drawings = [],
  liveStroke = null,
  activeTool = 'select',
  strokeColor = '#facc15',
  strokeWidth = 6,
  curveFlip = false,
  interactive = false,
  isFadingOut = false,
  onLiveStroke,
  onCommitStroke,
  onEraseStroke,
}) {
  const canvasRef = useRef(null);
  const draftRef = useRef(null);
  const [polyPoints, setPolyPoints] = useState([]);
  const liveRafRef = useRef(null);
  const lastLivePayloadRef = useRef(null);

  const isDrawingTool = interactive && activeTool !== 'select';

  // Reset unfinished polygon when switching tools
  useEffect(() => {
    if (activeTool !== 'polygon' && polyPoints.length > 0) {
      setPolyPoints([]);
      onLiveStroke?.(null);
    }
  }, [activeTool]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render all finalized + live + draft strokes
  const drawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    for (const s of drawings) {
      renderStroke(ctx, s, false);
    }
    if (liveStroke) {
      renderStroke(ctx, liveStroke, liveStroke.type === 'polygon');
    }
    if (draftRef.current) {
      renderStroke(ctx, draftRef.current, draftRef.current.type === 'polygon');
    }
    if (polyPoints.length > 0) {
      renderStroke(
        ctx,
        {
          id: 'poly-draft',
          type: 'polygon',
          color: strokeColor,
          width: strokeWidth,
          points: polyPoints,
          closed: false,
        },
        true
      );
    }
  }, [drawings, liveStroke, polyPoints, strokeColor, strokeWidth]);

  useEffect(() => {
    drawAll();
  }, [drawAll]);

  const scheduleEmitLive = useCallback(
    (payload) => {
      lastLivePayloadRef.current = payload;
      if (liveRafRef.current) return;
      liveRafRef.current = requestAnimationFrame(() => {
        liveRafRef.current = null;
        onLiveStroke?.(lastLivePayloadRef.current);
      });
    },
    [onLiveStroke]
  );

  const getNormalizedPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0.002, Math.min(0.998, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0.002, Math.min(0.998, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitPolygon = useCallback(() => {
    if (polyPoints.length < 3) {
      setPolyPoints([]);
      onLiveStroke?.(null);
      return;
    }
    const finalStroke = {
      id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'polygon',
      color: strokeColor,
      width: strokeWidth,
      points: polyPoints,
      closed: true,
    };
    setPolyPoints([]);
    onLiveStroke?.(null);
    onCommitStroke?.(finalStroke);
  }, [polyPoints, strokeColor, strokeWidth, onCommitStroke, onLiveStroke]);

  const tryEraseAt = (pt) => {
    for (let i = drawings.length - 1; i >= 0; i--) {
      if (hitTestStroke(drawings[i], pt.x, pt.y)) {
        onEraseStroke?.(drawings[i].id);
        return true;
      }
    }
    return false;
  };

  const handlePointerDown = (e) => {
    if (!isDrawingTool) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = getNormalizedPoint(e);

    if (activeTool === 'eraser') {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      draftRef.current = { erasing: true };
      tryEraseAt(pt);
      return;
    }

    if (activeTool === 'polygon') {
      if (polyPoints.length >= 3) {
        const first = polyPoints[0];
        const dist = Math.hypot((pt.x - first.x) * STAGE_WIDTH, (pt.y - first.y) * STAGE_HEIGHT);
        if (dist < 42) {
          commitPolygon();
          return;
        }
      }
      const next = [...polyPoints, pt];
      setPolyPoints(next);
      scheduleEmitLive({
        id: 'poly-live',
        type: 'polygon',
        color: strokeColor,
        width: strokeWidth,
        points: next,
        closed: false,
      });
      return;
    }

    e.currentTarget.setPointerCapture?.(e.pointerId);
    const id = `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (activeTool === 'pen') {
      draftRef.current = {
        id,
        type: 'pen',
        color: strokeColor,
        width: strokeWidth,
        points: [pt],
      };
    } else if (['arrow', 'curvedArrow', 'dashed', 'circle'].includes(activeTool)) {
      draftRef.current = {
        id,
        type: activeTool,
        color: strokeColor,
        width: strokeWidth,
        start: pt,
        end: pt,
        bend: curveFlip ? -0.26 : 0.26,
      };
    }

    drawAll();
    scheduleEmitLive(draftRef.current);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingTool || !draftRef.current) return;
    e.preventDefault();
    const pt = getNormalizedPoint(e);

    if (activeTool === 'eraser' && draftRef.current.erasing) {
      tryEraseAt(pt);
      return;
    }

    if (draftRef.current.type === 'pen') {
      const pts = draftRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.0028) {
        pts.push(pt);
        drawAll();
        scheduleEmitLive({ ...draftRef.current, points: [...pts] });
      }
    } else if (['arrow', 'curvedArrow', 'dashed', 'circle'].includes(draftRef.current.type)) {
      draftRef.current = { ...draftRef.current, end: pt };
      drawAll();
      scheduleEmitLive(draftRef.current);
    }
  };

  const handlePointerUp = (e) => {
    if (!isDrawingTool || !draftRef.current) return;
    e.preventDefault();
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    if (activeTool === 'eraser') {
      draftRef.current = null;
      return;
    }

    const finished = draftRef.current;
    draftRef.current = null;
    onLiveStroke?.(null);

    if (finished.type === 'pen' && finished.points.length >= 2) {
      onCommitStroke?.(finished);
    } else if (finished.start && finished.end) {
      const dist = Math.hypot(
        (finished.end.x - finished.start.x) * STAGE_WIDTH,
        (finished.end.y - finished.start.y) * STAGE_HEIGHT
      );
      if (dist > 14) {
        onCommitStroke?.(finished);
      }
    }
    drawAll();
  };

  return (
    <div
      className={`absolute inset-0 ${isFadingOut ? 'drawings-fade-out' : 'drawings-visible'}`}
      style={{ zIndex: isDrawingTool ? 60 : 28, pointerEvents: isDrawingTool ? 'auto' : 'none' }}
    >
      <canvas
        ref={canvasRef}
        width={STAGE_WIDTH}
        height={STAGE_HEIGHT}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`w-full h-full block touch-none ${
          isDrawingTool
            ? activeTool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
            : 'pointer-events-none'
        }`}
      />

      {/* Floating action pills while composing a shaded Polygon zone */}
      {interactive && activeTool === 'polygon' && polyPoints.length > 0 && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 broadcast-panel rounded-full px-3 py-1.5 shadow-xl"
          style={{ zIndex: 80 }}
        >
          <span className="text-xs font-semibold text-slate-200">
            {polyPoints.length} ponto{polyPoints.length > 1 ? 's' : ''}
          </span>
          {polyPoints.length >= 3 && (
            <button
              type="button"
              onClick={commitPolygon}
              className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-bold text-xs active:scale-95 transition"
            >
              Fechar Zona
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPolyPoints([]);
              onLiveStroke?.(null);
            }}
            className="px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 font-semibold text-xs hover:bg-slate-700 active:scale-95 transition"
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
