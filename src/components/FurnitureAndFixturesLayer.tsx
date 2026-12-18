import React from 'react';
import type { BathroomFixture, FurnitureItem } from '../types/floorplan';
import { formatCm } from '../utils/geometry';

interface FurnitureAndFixturesLayerProps {
  fixtures: BathroomFixture[];
  furniture: FurnitureItem[];
  selectedFixtureId: string | null;
  selectedFurnitureId: string | null;
  onSelectFixture: (id: string) => void;
  onSelectFurniture: (id: string) => void;
  isInteractingRef: React.MutableRefObject<boolean>;
}

export const FurnitureAndFixturesLayer = React.memo(function FurnitureAndFixturesLayer({
  fixtures,
  furniture,
  selectedFixtureId,
  selectedFurnitureId,
  onSelectFixture,
  onSelectFurniture,
  isInteractingRef,
}: FurnitureAndFixturesLayerProps) {
  const renderFixture = (fix: BathroomFixture) => {
    const isSelected = selectedFixtureId === fix.id;
    const stroke = isSelected ? '#B45309' : '#57534E';
    const strokeW = isSelected ? 1.8 : 1.0;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFixture(fix.id);
    };

    if (fix.kind === 'bathtub') {
      // PAA VARIO LONG 1700x750 Cast Stone bathtub along right bathroom wall + 13 cm tiled ledge at north end
      // Exact CAD blueprint dimensions:
      // - Outer rectangular top rim: 75.0 x 170.0 cm
      // - Top stadium-oval basin opening: 64.0 cm wide (5.5 cm side rims, 14.5 cm north backrest shelf, 6.5 cm south rim)
      // - Inner stadium-oval bottom contour: 49.0 x 127.0 cm (shifted towards south drain end)
      // - Drain center: 29.5 cm from south end
      const { x, y, widthCm: w, depthCm: h } = fix;
      const ledgeH = 13.0;
      const cx = x + w / 2;
      const drainY = y + h - 29.5;
      return (
        <g key={fix.id} className="cursor-pointer" onClick={handleClick}>
          {/* Tiled 13 cm ledge between north bathroom wall and tub */}
          <rect
            x={x}
            y={y - ledgeH}
            width={w}
            height={ledgeH}
            fill="#EAE3D5"
            stroke="#C6BCAE"
            strokeWidth={0.75}
          />
          {/* Cantilevered 22 mm rectangular Cast Stone top deck (75 x 170 cm) */}
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={1.2}
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth={strokeW}
          />
          {/* Top stadium-oval basin opening (64.0 x 149.0 cm, rx = 32 cm) */}
          <rect
            x={x + 5.5}
            y={y + 14.5}
            width={64.0}
            height={149.0}
            rx={32.0}
            fill="#F4F8FA"
            stroke="#94A3B8"
            strokeWidth={0.95}
          />
          {/* Inner bottom stadium-oval contour (49.0 x 122.0 cm, rx = 24.5 cm, showing reclined north backrest slope!) */}
          <rect
            x={x + 13.0}
            y={y + 34.5}
            width={49.0}
            height={122.0}
            rx={24.5}
            fill="#FFFFFF"
            fillOpacity={0.55}
            stroke="#CBD5E1"
            strokeWidth={0.75}
          />
          {/* Silver chrome drain circle at 29.5 cm from south end + crosshairs */}
          <line x1={cx - 5.5} y1={drainY} x2={cx + 5.5} y2={drainY} stroke="#94A3B8" strokeWidth={0.5} />
          <line x1={cx} y1={drainY - 5.5} x2={cx} y2={drainY + 5.5} stroke="#94A3B8" strokeWidth={0.5} />
          <circle cx={cx} cy={drainY} r={3.5} fill="#BCC6D2" stroke="#64748B" strokeWidth={0.8} />
          <circle cx={cx} cy={drainY} r={1.2} fill="#64748B" />
          {/*Grohe Eurosmart New silver chrome wall mixer at south end */}
          <rect x={cx - 10} y={y + h - 5.2} width={20} height={3.4} rx={1.2} fill="#BCC6D2" stroke="#64748B" strokeWidth={0.65} />
          <rect x={cx - 1.8} y={y + h - 12.5} width={3.6} height={8.2} rx={1.2} fill="#D4DCE6" stroke="#64748B" strokeWidth={0.65} />
        </g>
      );
    }

    if (fix.kind === 'sink') {
      // Duravit No.1 600x460 mounted on west wall (x=554.5, width=46, depth/length along wall=60)
      // Exact CAD plan dimensions (Image 2):
      // - Tap ledge: 13.0 cm from wall (faucet center at 6.5 cm from wall)
      // - Inner rectangular bowl: 30.5 cm x 55.2 cm (thin 2.5 cm front & 2.4 cm side rims)
      // - Drain center: 21.0 cm from wall with crosshairs + chrome click-clack waste
      const { x, y, widthCm: w, depthCm: h } = fix;
      const cy = y + h / 2;
      const faucetX = x + 6.5;
      const drainX = x + 21.0;
      return (
        <g key={fix.id} className="cursor-pointer" onClick={handleClick}>
          {/* Ceramic outer shell (flat back at wall, gently rounded front corners) */}
          <path
            d={`M ${x} ${y} L ${x + w - 3} ${y} Q ${x + w} ${y} ${x + w} ${y + 3} L ${x + w} ${y + h - 3} Q ${x + w} ${y + h} ${x + w - 3} ${y + h} L ${x} ${y + h} Z`}
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth={strokeW}
          />
          {/* Inner rectangular ceramic bowl (30.5 x 55.2 cm, sleek 2.5 cm front/side rims) */}
          <rect
            x={x + 13.0}
            y={y + 2.4}
            width={30.5}
            height={h - 4.8}
            rx={2.5}
            fill="#F4F8FA"
            stroke="#94A3B8"
            strokeWidth={0.85}
          />
          {/* Rear overflow ring under faucet ledge */}
          <circle cx={x + 14.3} cy={cy} r={1.0} fill="#64748B" />
          {/* Silver chrome click-clack drain (Ø6.3 cm at 21.0 cm from wall) */}
          <line x1={drainX - 5} y1={cy} x2={drainX + 5} y2={cy} stroke="#94A3B8" strokeWidth={0.45} />
          <line x1={drainX} y1={cy - 5} x2={drainX} y2={cy + 5} stroke="#94A3B8" strokeWidth={0.45} />
          <circle cx={drainX} cy={cy} r={3.15} fill="#BCC6D2" stroke="#64748B" strokeWidth={0.75} />
          <circle cx={drainX} cy={cy} r={1.8} fill="#D4DCE6" stroke="#64748B" strokeWidth={0.5} />
          {/* GROHE Eurosmart M-Size chrome mixer (Ø4.6 cm column at 6.5 cm, reach 12.2 cm!) */}
          <circle cx={faucetX} cy={cy} r={2.3} fill="#BCC6D2" stroke="#64748B" strokeWidth={0.65} />
          <path
            d={`M ${faucetX} ${cy - 1.5} L ${faucetX + 12.5} ${cy - 1.1} L ${faucetX + 13.5} ${cy} L ${faucetX + 12.5} ${cy + 1.1} L ${faucetX} ${cy + 1.5} Z`}
            fill="#D4DCE6"
            stroke="#64748B"
            strokeWidth={0.6}
          />
        </g>
      );
    }

    if (fix.kind === 'toilet') {
      // Duravit D-Neo Rimless 370x540 wall-hung against south plumbing duct (y=977.1)
      // Exact CAD plan dimensions (Image 3):
      // - Width at wall: 37.0 cm, tapering slightly to 36.0 cm D-nose (r = 18.0 cm), length 54.0 cm
      // - Exposed rear ceramic shelf: 8.0 cm from wall (hinge line at y + h - 8.0, bolt centers at 18.5 cm spacing)
      // - Inner rimless bowl opening: 27.5 cm wide x 32.5 cm long (up to 42.5 cm from front nose)
      const { x, y, widthCm: w, depthCm: h } = fix;
      const cx = x + w / 2;
      const r = 18.0;
      const outerPath = `M ${x} ${y + h} L ${x + 0.5} ${y + r} A ${r} ${r} 0 0 1 ${x + w - 0.5} ${y + r} L ${x + w} ${y + h} Z`;
      const ir = 13.75; // 275 / 2 mm
      const innerFrontY = y + 5.0;
      const innerBackY = y + 37.5; // 5 + 32.5 = 37.5 cm
      const innerPath = `M ${cx - ir} ${innerBackY - 6} L ${cx - ir} ${innerFrontY + ir} A ${ir} ${ir} 0 0 1 ${cx + ir} ${innerFrontY + ir} L ${cx + ir} ${innerBackY - 6} Q ${cx + ir} ${innerBackY} ${cx} ${innerBackY} Q ${cx - ir} ${innerBackY} ${cx - ir} ${innerBackY - 6} Z`;

      return (
        <g key={fix.id} className="cursor-pointer" onClick={handleClick}>
          {/* Wall-hung porcelain D-body (370 -> 360 x 540 mm) */}
          <path d={outerPath} fill="#FFFFFF" stroke={stroke} strokeWidth={strokeW} />
          {/* Inner rimless bowl contour (275 x 325 mm) */}
          <path d={innerPath} fill="#F4F8FA" stroke="#94A3B8" strokeWidth={0.85} />
          {/* Inner water trap contour */}
          <path
            d={`M ${cx - 6.5} ${innerBackY - 3.5} L ${cx - 6.5} ${innerFrontY + 19} A 6.5 6.5 0 0 1 ${cx + 6.5} ${innerFrontY + 19} L ${cx + 6.5} ${innerBackY - 3.5} Z`}
            fill="#EBF2F6"
            stroke="#CBD5E1"
            strokeWidth={0.65}
          />
          {/* Wrap-over seat cover hinge seam at 8.0 cm from wall + 18.5 cm mounting points */}
          <line x1={x + 0.4} y1={y + h - 8.0} x2={x + w - 0.4} y2={y + h - 8.0} stroke="#94A3B8" strokeWidth={0.8} />
          <circle cx={cx - 9.25} cy={y + h - 4.2} r={1.1} fill="none" stroke="#94A3B8" strokeWidth={0.55} />
          <circle cx={cx + 9.25} cy={y + h - 4.2} r={1.1} fill="none" stroke="#94A3B8" strokeWidth={0.55} />
          {/* Silver chrome flush plate Skate Cosmo duo on duct top face */}
          <rect
            x={cx - 8.5}
            y={y + h + 0.8}
            width={17}
            height={3.2}
            rx={0.8}
            fill="#BCC6D2"
            stroke="#64748B"
            strokeWidth={0.65}
          />
        </g>
      );
    }

    if (fix.kind === 'towel-warmer') {
      // Zehnder Aura 500 mm silver chrome ladder rail mounted on north bathroom wall
      const { x, y, widthCm: w, depthCm: h } = fix;
      return (
        <g key={fix.id} className="cursor-pointer" onClick={handleClick}>
          {/* Invisible comfortable click target */}
          <rect x={x - 2} y={y} width={w + 4} height={h + 4} fill="transparent" />
          {/* Silver chrome wall brackets */}
          <rect x={x + 5} y={y} width={3} height={h - 2} fill="#94A3B8" />
          <rect x={x + w - 8} y={y} width={3} height={h - 2} fill="#94A3B8" />
          {/* Silver chrome horizontal rail */}
          <rect
            x={x}
            y={y + h - 3.2}
            width={w}
            height={3.2}
            rx={1.5}
            fill={isSelected ? '#FDE68A' : '#BCC6D2'}
            stroke={isSelected ? '#B45309' : '#64748B'}
            strokeWidth={0.85}
          />
        </g>
      );
    }

    if (fix.kind === 'radiator') {
      // Wall-mounted panel radiator (13 cm protrusion x 100 cm length) + 10 cm thermostatic valve at north (top) end
      const { x, y, widthCm: w, depthCm: h } = fix;
      const bodyW = w - 2.5; // 2.5 cm wall bracket gap, total protrusion = 13 cm
      const bodyX = x + 2.5;
      const ribCount = 12;

      return (
        <g key={fix.id} className="cursor-pointer" onClick={handleClick}>
          {/* Wall mounting brackets */}
          <rect x={x} y={y + 12} width={3} height={4} fill="#94A3B8" />
          <rect x={x} y={y + h - 16} width={3} height={4} fill="#94A3B8" />

          {/* Panel radiator main casing */}
          <rect
            x={bodyX}
            y={y}
            width={bodyW}
            height={h}
            rx={1.5}
            fill={isSelected ? '#FEF3C7' : '#F8FAFC'}
            stroke={isSelected ? '#B45309' : '#475569'}
            strokeWidth={isSelected ? 1.6 : 1.0}
          />
          {/* Double-panel inner divider & convection grille fins */}
          <line
            x1={bodyX + bodyW / 2}
            y1={y + 2}
            x2={bodyX + bodyW / 2}
            y2={y + h - 2}
            stroke="#94A3B8"
            strokeWidth={0.65}
            className="pointer-events-none"
          />
          {Array.from({ length: ribCount }).map((_, idx) => {
            const ry = y + ((idx + 1) * h) / (ribCount + 1);
            return (
              <line
                key={idx}
                x1={bodyX + 1.5}
                y1={ry}
                x2={bodyX + bodyW - 1.5}
                y2={ry}
                stroke="#CBD5E1"
                strokeWidth={0.6}
                className="pointer-events-none"
              />
            );
          })}

          {/* South/bottom thermostatic regulator valve (10 cm long) */}
          <rect
            x={bodyX + bodyW / 2 - 1.5}
            y={y + h}
            width={3}
            height={4.5}
            fill="#94A3B8"
            stroke="#475569"
            strokeWidth={0.5}
          />
          <rect
            x={bodyX + bodyW / 2 - 2.6}
            y={y + h + 4.2}
            width={5.2}
            height={5.8}
            rx={1.5}
            fill={isSelected ? '#FDE68A' : '#FFFFFF'}
            stroke={isSelected ? '#B45309' : '#475569'}
            strokeWidth={0.85}
          />
        </g>
      );
    }

    return null;
  };

  const renderWardrobe = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: h, sections = 3, frontSide } = item;
    const isHorizontal = frontSide === 'south' || frontSide === 'north';
    const doorBand = 3.2;

    const stroke = isSelected ? '#B45309' : '#5C554C';
    const fill = isSelected ? '#F5ECD9' : '#EFEAE0';

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    // Architectural door front band & section dividers
    const doorRect =
      frontSide === 'south'
        ? { x, y: y + h - doorBand, w, h: doorBand }
        : frontSide === 'north'
          ? { x, y, w, h: doorBand }
          : frontSide === 'west'
            ? { x, y, w: doorBand, h }
            : { x: x + w - doorBand, y, w: doorBand, h };

    const sectionLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let i = 1; i < sections; i++) {
      if (isHorizontal) {
        const sx = x + (w * i) / sections;
        sectionLines.push({ x1: sx, y1: y, x2: sx, y2: y + h });
      } else {
        const sy = y + (h * i) / sections;
        sectionLines.push({ x1: x, y1: sy, x2: x + w, y2: sy });
      }
    }

    const cx = x + w / 2;
    const cy = y + h / 2;
    const dimText = isHorizontal
      ? `${formatCm(w)}×${formatCm(h)}`
      : `${formatCm(h)}×${formatCm(w)}`;

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Main cabinet footprint */}
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={fill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />

        {/* Subtle architectural interior diagonal & hanging rod lines */}
        <g className="pointer-events-none" opacity={0.45}>
          {isHorizontal ? (
            <>
              <line x1={x + 4} y1={y + (h - doorBand) / 2} x2={x + w - 4} y2={y + (h - doorBand) / 2} stroke="#8C8377" strokeWidth={0.8} strokeDasharray="4 3" />
              <line x1={x} y1={y} x2={x + w} y2={y + h - doorBand} stroke="#A89F91" strokeWidth={0.55} />
              <line x1={x + w} y1={y} x2={x} y2={y + h - doorBand} stroke="#A89F91" strokeWidth={0.55} />
            </>
          ) : (
            <>
              <line x1={x + doorBand + (w - doorBand) / 2} y1={y + 4} x2={x + doorBand + (w - doorBand) / 2} y2={y + h - 4} stroke="#8C8377" strokeWidth={0.8} strokeDasharray="4 3" />
              <line x1={x + doorBand} y1={y} x2={x + w} y2={y + h} stroke="#A89F91" strokeWidth={0.55} />
              <line x1={x + w} y1={y} x2={x + doorBand} y2={y + h} stroke="#A89F91" strokeWidth={0.55} />
            </>
          )}
        </g>

        {/* Section divider lines */}
        {sectionLines.map((l, idx) => (
          <line
            key={idx}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke="#9E9588"
            strokeWidth={0.7}
            className="pointer-events-none"
          />
        ))}

        {/* Cabinet door fascia along front side */}
        <rect
          x={doorRect.x}
          y={doorRect.y}
          width={doorRect.w}
          height={doorRect.h}
          fill={isSelected ? '#E5CFA5' : '#DDD5C7'}
          stroke={stroke}
          strokeWidth={0.85}
          className="pointer-events-none"
        />

        {/* Crisp centered label */}
        <g
          transform={`translate(${cx}, ${cy})${!isHorizontal ? ' rotate(-90)' : ''}`}
          className="pointer-events-none select-none"
        >
          <text
            x={0}
            y={-2}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={600}
            fill="#44403C"
            stroke={fill}
            strokeWidth={3}
            paintOrder="stroke"
          >
            Шкаф
          </text>
          <text
            x={0}
            y={9.5}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={500}
            fill="#78716C"
            stroke={fill}
            strokeWidth={2.5}
            paintOrder="stroke"
            className="font-mono-num"
          >
            {dimText}
          </text>
        </g>
      </g>
    );
  };

  const renderSofa = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: h } = item;
    const armW = 24.0; // Iconic wide IKEA KIVIK armrests (24 cm each)
    const seatW = (w - armW * 2) / 2; // 90 cm per seat cushion
    const backD = 26.0;
    const backFrameD = 7.0;
    const seatD = h - backD - backFrameD; // 62 cm seat cushion depth

    const baseFill = isSelected ? '#EFE4CF' : item.colorHex ?? '#E2DCD0';
    const armFill = isSelected ? '#E7D8BC' : '#D9D2C4';
    const backFill = isSelected ? '#E4D3B4' : '#D5CEBF';
    const stroke = isSelected ? '#B45309' : '#6B655D';
    const seamStroke = isSelected ? '#B45309' : '#9B9386';

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Subtle floor shadow */}
        <rect
          x={x + 1.5}
          y={y - 1.5}
          width={w}
          height={h}
          rx={4}
          fill="#1C1917"
          opacity={0.07}
          className="pointer-events-none"
        />

        {/* Back frame rail */}
        <rect
          x={x}
          y={y + h - backFrameD}
          width={w}
          height={backFrameD}
          rx={2}
          fill={armFill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.7 : 1.0}
        />

        {/* Left wide armrest */}
        <rect
          x={x}
          y={y + 2}
          width={armW}
          height={h - 2}
          rx={3}
          fill={armFill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.7 : 1.05}
        />
        <rect
          x={x + 3.5}
          y={y + 5.5}
          width={armW - 7}
          height={h - 9}
          rx={1.5}
          fill="none"
          stroke={seamStroke}
          strokeWidth={0.55}
          opacity={0.65}
          className="pointer-events-none"
        />

        {/* Right wide armrest */}
        <rect
          x={x + w - armW}
          y={y + 2}
          width={armW}
          height={h - 2}
          rx={3}
          fill={armFill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.7 : 1.05}
        />
        <rect
          x={x + w - armW + 3.5}
          y={y + 5.5}
          width={armW - 7}
          height={h - 9}
          rx={1.5}
          fill="none"
          stroke={seamStroke}
          strokeWidth={0.55}
          opacity={0.65}
          className="pointer-events-none"
        />

        {/* 2 Seat cushions */}
        {[0, 1].map((idx) => (
          <g key={`seat-${idx}`}>
            <rect
              x={x + armW + idx * seatW + 0.6}
              y={y}
              width={seatW - 1.2}
              height={seatD}
              rx={4.5}
              fill={baseFill}
              stroke={stroke}
              strokeWidth={isSelected ? 1.5 : 0.95}
            />
            <rect
              x={x + armW + idx * seatW + 4.5}
              y={y + 4}
              width={seatW - 9}
              height={seatD - 8}
              rx={3}
              fill="none"
              stroke={seamStroke}
              strokeWidth={0.5}
              opacity={0.5}
              className="pointer-events-none"
            />
          </g>
        ))}

        {/* 2 Backrest cushions */}
        {[0, 1].map((idx) => (
          <rect
            key={`back-${idx}`}
            x={x + armW + idx * seatW + 1}
            y={y + seatD - 1}
            width={seatW - 2}
            height={backD}
            rx={6}
            fill={backFill}
            stroke={stroke}
            strokeWidth={isSelected ? 1.5 : 0.95}
          />
        ))}

        {/* 4 Diagonally angled corner cushions tucked into both KIVIK corners (33-38 deg) */}
        <g className="pointer-events-none">
          {/* Left rear dark navy cushion bridging armrest & backrest */}
          <rect
            x={x + armW + 1}
            y={y + seatD - 18}
            width={36}
            height={12}
            rx={4.5}
            transform={`rotate(33 ${x + armW + 19} ${y + seatD - 12})`}
            fill="#152036"
            stroke="#0C1320"
            strokeWidth={0.8}
          />
          {/* Left front muted slate-blue cushion */}
          <rect
            x={x + armW + 13}
            y={y + seatD - 27}
            width={33}
            height={11}
            rx={4}
            transform={`rotate(37 ${x + armW + 29} ${y + seatD - 21})`}
            fill="#4C5A68"
            stroke="#2B343E"
            strokeWidth={0.75}
          />
          {/* Right rear dark navy cushion bridging armrest & backrest */}
          <rect
            x={x + w - armW - 37}
            y={y + seatD - 18}
            width={36}
            height={12}
            rx={4.5}
            transform={`rotate(-33 ${x + w - armW - 19} ${y + seatD - 12})`}
            fill="#152036"
            stroke="#0C1320"
            strokeWidth={0.8}
          />
          {/* Right front muted slate-blue cushion */}
          <rect
            x={x + w - armW - 46}
            y={y + seatD - 27}
            width={33}
            height={11}
            rx={4}
            transform={`rotate(-37 ${x + w - armW - 29} ${y + seatD - 21})`}
            fill="#4C5A68"
            stroke="#2B343E"
            strokeWidth={0.75}
          />
        </g>

        {/* Clean label */}
        <g transform={`translate(${x + w / 2}, ${y + seatD / 2})`} className="pointer-events-none select-none">
          <text
            x={0}
            y={-1}
            textAnchor="middle"
            fontSize={9.5}
            fontWeight={600}
            fill="#44403C"
            stroke={baseFill}
            strokeWidth={3}
            paintOrder="stroke"
          >
            KIVIK
          </text>
          <text
            x={0}
            y={10}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={500}
            fill="#78716C"
            stroke={baseFill}
            strokeWidth={2.5}
            paintOrder="stroke"
            className="font-mono-num"
          >
            {formatCm(w)}×{formatCm(h)}
          </text>
        </g>
      </g>
    );
  };

  const renderOttoman = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: h } = item;
    const baseFill = isSelected ? '#EFE4CF' : item.colorHex ?? '#E2DCD0';
    const stroke = isSelected ? '#B45309' : '#6B655D';
    const seamStroke = isSelected ? '#B45309' : '#9B9386';

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Subtle floor shadow */}
        <rect
          x={x + 1.5}
          y={y - 1.5}
          width={w}
          height={h}
          rx={6}
          fill="#1C1917"
          opacity={0.07}
          className="pointer-events-none"
        />
        {/* Outer KIVIK ottoman cushion */}
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={6}
          fill={baseFill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.7 : 1.05}
        />
        {/* Piped top-stitching seam */}
        <rect
          x={x + 4}
          y={y + 4}
          width={w - 8}
          height={h - 8}
          rx={4}
          fill="none"
          stroke={seamStroke}
          strokeWidth={0.65}
          strokeDasharray="3 2"
          opacity={0.7}
          className="pointer-events-none"
        />
        {/* Label */}
        <g transform={`translate(${x + w / 2}, ${y + h / 2})`} className="pointer-events-none select-none">
          <text
            x={0}
            y={-1}
            textAnchor="middle"
            fontSize={9}
            fontWeight={600}
            fill="#44403C"
            stroke={baseFill}
            strokeWidth={3}
            paintOrder="stroke"
          >
            Пуф
          </text>
          <text
            x={0}
            y={9.5}
            textAnchor="middle"
            fontSize={8}
            fontWeight={500}
            fill="#78716C"
            stroke={baseFill}
            strokeWidth={2.5}
            paintOrder="stroke"
            className="font-mono-num"
          >
            {formatCm(w)}×{formatCm(h)}
          </text>
        </g>
      </g>
    );
  };

  const renderTv = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const stroke = isSelected ? '#B45309' : '#1E293B';
    const bodyFill = isSelected ? '#FEF3C7' : '#2C3238';

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* VESA 300x300 wall bracket arms */}
        <rect
          x={x + w / 2 - 21}
          y={y}
          width={42}
          height={2.5}
          fill="#64748B"
          className="pointer-events-none"
        />
        <line
          x1={x + w / 2 - 15}
          y1={y + 2.5}
          x2={x + w / 2 - 15}
          y2={y + 5.5}
          stroke="#475569"
          strokeWidth={1.6}
          className="pointer-events-none"
        />
        <line
          x1={x + w / 2 + 15}
          y1={y + 2.5}
          x2={x + w / 2 + 15}
          y2={y + 5.5}
          stroke="#475569"
          strokeWidth={1.6}
          className="pointer-events-none"
        />
        {/* Rear Mini-LED chassis body */}
        <rect
          x={x + 6}
          y={y + 2.5}
          width={w - 12}
          height={d - 5}
          rx={1.5}
          fill="#1E2329"
          stroke={stroke}
          strokeWidth={0.8}
        />
        {/* Full-width 122.6 cm slim metallic screen panel */}
        <rect
          x={x}
          y={y + d - 3.2}
          width={w}
          height={3.2}
          rx={1}
          fill={bodyFill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.5 : 0.9}
        />
        {/* Label below TV */}
        <g transform={`translate(${x + w / 2}, ${y + d + 11})`} className="pointer-events-none select-none">
          <text
            x={0}
            y={0}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={600}
            fill="#334155"
            stroke="#F6F4EE"
            strokeWidth={3}
            paintOrder="stroke"
          >
            Xiaomi 55&quot; · {formatCm(w)} см
          </text>
        </g>
      </g>
    );
  };

  const renderMediaWall = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const fill = isSelected ? '#F3DFC1' : '#C9B39B';
    const openCubeFill = isSelected ? '#E5C69A' : '#B59B80';
    const stroke = isSelected ? '#B45309' : '#574332';

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    // Unified 245.4 x 35 cm low TV console: 70 + 70 + 35 (open cube) + 70
    const benchSplits = [70, 140, 175];

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Unified 245.4 x 35 cm low console footprint */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={1.5}
          fill={fill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.6 : 1.0}
        />
        {/* Subtle shading for the 35 cm open cube (140..175 cm) */}
        <rect
          x={x + 140}
          y={y + 0.6}
          width={35}
          height={d - 1.2}
          fill={openCubeFill}
          className="pointer-events-none"
        />
        {/* Module seam dividers: 70 | 70 | 35 | 70 */}
        {benchSplits.map((sx) => (
          <line
            key={`ek-div-${sx}`}
            x1={x + sx}
            y1={y}
            x2={x + sx}
            y2={y + d}
            stroke={stroke}
            strokeWidth={0.65}
            opacity={0.75}
            className="pointer-events-none"
          />
        ))}
        {/* Label centered on console */}
        <g transform={`translate(${x + w / 2}, ${y + d / 2 + 3})`} className="pointer-events-none select-none">
          <text
            x={0}
            y={0}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={600}
            fill="#3B2B1E"
            stroke={fill}
            strokeWidth={2.8}
            paintOrder="stroke"
          >
            EKET · {formatCm(w)}×{formatCm(d)}
          </text>
        </g>
      </g>
    );
  };

  const renderLivingCurtains2D = () => {
    // Architectural wavy sheer curtain line along living room West facade wall (x=215.2, y=316..654)
    const pts: string[] = [];
    const y0 = 316;
    const y1 = 654;
    const steps = 68;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const py = y0 + t * (y1 - y0);
      const px = 215.2 + Math.sin(t * 24 * Math.PI * 2) * 2.4;
      pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    return (
      <g className="pointer-events-none" opacity={0.72}>
        <line
          x1={215.2}
          y1={315.5}
          x2={215.2}
          y2={654.5}
          stroke="#CBD5E1"
          strokeWidth={1.2}
        />
        <path d={pts.join(' ')} fill="none" stroke="#94A3B8" strokeWidth={0.95} />
      </g>
    );
  };

  const renderLaundryCabinet = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    const fill = isSelected ? '#F5ECD9' : '#DFD9D0';
    const stroke = isSelected ? '#B45309' : '#57534E';

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Outer built-in cabinet footprint (70x70 cm, NCS S 4005-Y50R) */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          fill={fill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.8 : 1.15}
        />
        {/* Inner appliance outline (UDDARP 60x64 cm) */}
        <rect
          x={x + 5}
          y={y + 3.2}
          width={w - 10}
          height={d - 6.4}
          rx={1.5}
          fill="#FAF8F3"
          fillOpacity={0.75}
          stroke="#78716C"
          strokeWidth={0.7}
          className="pointer-events-none"
        />
        {/* Drum silhouette */}
        <circle
          cx={cx}
          cy={cy}
          r={16}
          fill="none"
          stroke="#78716C"
          strokeWidth={0.75}
          strokeDasharray="3 2"
          className="pointer-events-none"
        />
        {/* Front hinged doors band facing north */}
        <rect
          x={x}
          y={y}
          width={w}
          height={3}
          fill={isSelected ? '#B45309' : '#7C736B'}
          opacity={0.75}
          className="pointer-events-none"
        />
        <line
          x1={cx}
          y1={y}
          x2={cx}
          y2={y + 3}
          stroke="#FAF8F3"
          strokeWidth={0.7}
          className="pointer-events-none"
        />
        <g className="pointer-events-none select-none">
          <text
            x={cx}
            y={cy - 1.5}
            textAnchor="middle"
            fontSize={7.2}
            fontWeight={600}
            fill="#292524"
          >
            UDDARP ×2
          </text>
          <text
            x={cx}
            y={cy + 8.5}
            textAnchor="middle"
            fontSize={6.2}
            fill="#57534E"
            className="font-mono-num"
          >
            + Vallox · 70×70
          </text>
        </g>
      </g>
    );
  };

  const renderConsoleShelf = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    const fill = isSelected ? '#B9926E' : '#7A604A';
    const stroke = isSelected ? '#B45309' : '#4A392B';

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={1.2}
          fill={fill}
          stroke={stroke}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />
        {/* Side waterfall leg thickness hints (3 cm) */}
        <line
          x1={x + 3}
          y1={y + 0.8}
          x2={x + 3}
          y2={y + d - 0.8}
          stroke="#4A392B"
          strokeWidth={0.6}
          opacity={0.55}
          className="pointer-events-none"
        />
        <line
          x1={x + w - 3}
          y1={y + 0.8}
          x2={x + w - 3}
          y2={y + d - 0.8}
          stroke="#4A392B"
          strokeWidth={0.6}
          opacity={0.55}
          className="pointer-events-none"
        />
        <text
          x={cx}
          y={cy + 2.5}
          textAnchor="middle"
          fontSize={6.8}
          fontWeight={600}
          fill="#FAF8F3"
          className="font-mono-num pointer-events-none select-none"
        >
          Полка-консоль · {formatCm(w)}×{formatCm(d)}
        </text>
      </g>
    );
  };

  const renderEntryMat = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const xBaseboard = x + w - 1.55;
    const xThreshold = x + w;
    const yDoorNorth = 672.5;
    const yDoorSouth = 767.9;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    const points = [
      `${x},${y}`,
      `${xBaseboard},${y}`,
      `${xBaseboard},${yDoorNorth}`,
      `${xThreshold},${yDoorNorth}`,
      `${xThreshold},${yDoorSouth}`,
      `${xBaseboard},${yDoorSouth}`,
      `${xBaseboard},${y + d}`,
      `${x},${y + d}`,
    ].join(' ');

    // Subtle horizontal ribs running perpendicular to entry door
    const ribLines: number[] = [];
    for (let ry = y + 3.5; ry < y + d - 2; ry += 4.2) {
      ribLines.push(ry);
    }

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        <polygon
          points={points}
          fill={isSelected ? '#4B5563' : '#35383E'}
          stroke={isSelected ? '#D97706' : '#1F2227'}
          strokeWidth={isSelected ? 1.8 : 1.0}
          opacity={0.92}
        />
        {ribLines.map((ry, i) => {
          const xEnd = ry >= yDoorNorth && ry <= yDoorSouth ? xThreshold - 0.8 : xBaseboard - 0.8;
          return (
            <line
              key={`mat-rib-${i}`}
              x1={x + 0.8}
              y1={ry}
              x2={xEnd}
              y2={ry}
              stroke="#5A5F69"
              strokeWidth={0.55}
              opacity={0.42}
              className="pointer-events-none"
            />
          );
        })}
        <text
          x={x + w / 2 - 1}
          y={y + d / 2 + 2}
          textAnchor="middle"
          fontSize={8.2}
          fontWeight={600}
          fill="#E5E7EB"
          stroke="#272A2F"
          strokeWidth={2.5}
          paintOrder="stroke"
          className="font-mono-num pointer-events-none select-none"
        >
          Ковёр · {formatCm(w)}×{formatCm(d)}
        </text>
      </g>
    );
  };

  const renderTurntable = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const platterCx = x + w / 2 - 4.6;
    const platterCy = y + d / 2 + 0.4;
    const pivotX = x + w / 2 + 14.6;
    const pivotY = y + d / 2 - 7.2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Matte-black plinth */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={1.5}
          fill={isSelected ? '#374151' : '#1E2025'}
          stroke={isSelected ? '#D97706' : '#0F1115'}
          strokeWidth={isSelected ? 1.8 : 1.0}
        />
        {/* 12" vinyl platter */}
        <circle
          cx={platterCx}
          cy={platterCy}
          r={14.8}
          fill="#0B0C0E"
          stroke="#9CA3AF"
          strokeWidth={0.7}
          className="pointer-events-none"
        />
        {/* Terracotta-red center label & brushed aluminum clamp puck */}
        <circle cx={platterCx} cy={platterCy} r={5.0} fill="#C93B2B" className="pointer-events-none" />
        <circle
          cx={platterCx}
          cy={platterCy}
          r={3.7}
          fill="#DCE0E6"
          stroke="#64748B"
          strokeWidth={0.5}
          className="pointer-events-none"
        />
        {/* Tonearm pivot & 8.6" arm */}
        <circle cx={pivotX} cy={pivotY} r={2.6} fill="#CBD5E1" className="pointer-events-none" />
        <line
          x1={pivotX}
          y1={pivotY}
          x2={pivotX + 0.6}
          y2={pivotY + 20.5}
          stroke="#94A3B8"
          strokeWidth={1.2}
          strokeLinecap="round"
          className="pointer-events-none"
        />
      </g>
    );
  };

  const renderVinylRack = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    const spineColors = ['#222A35', '#EAE2D3', '#C45C3E', '#6B705C', '#D49A45', '#101215'];
    const count = 6;
    const step = (w - 2.2) / count;

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Chrome wire base outline */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={1.2}
          fill={isSelected ? '#CBD5E1' : '#E2E8F0'}
          stroke={isSelected ? '#D97706' : '#64748B'}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />
        {/* Vertical vinyl sleeve spines top-down */}
        {Array.from({ length: count }).map((_, idx) => (
          <line
            key={`vr-${idx}`}
            x1={x + 1.5 + idx * step}
            y1={y + 1.4}
            x2={x + 1.5 + idx * step}
            y2={y + d - 1.4}
            stroke={spineColors[idx % spineColors.length]}
            strokeWidth={1.2}
            className="pointer-events-none"
          />
        ))}
      </g>
    );
  };

  const renderPlant = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;
    const r = Math.min(w, d) / 2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    const leafAngles = [0, 32, 68, 104, 140, 178, 214, 250, 286, 322];

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Woven seagrass basket footprint */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill={isSelected ? '#F2E8D8' : item.id.includes('pothos') ? '#EAE2D5' : '#B6956A'}
          stroke={isSelected ? '#B45309' : item.id.includes('pothos') ? '#A89F91' : '#6B5235'}
          strokeWidth={isSelected ? 1.8 : 1.1}
        />
        {item.id.includes('pothos') ? (
          <>
            {/* Long creeping Pothos vines extending left (-X) across EKET tabletop below Denon soundbar */}
            {[
              `M ${cx - 3} ${cy} Q ${cx - 22} ${cy + 5} ${cx - 56} ${cy + 1}`,
              `M ${cx - 2} ${cy + 4} Q ${cx - 20} ${cy + 12} ${cx - 44} ${cy + 16}`,
              `M ${cx - 3} ${cy - 3} Q ${cx - 18} ${cy - 8} ${cx - 42} ${cy - 5}`,
              `M ${cx + 2} ${cy + 4} Q ${cx + 6} ${cy + r + 5} ${cx + 8} ${cy + r + 9}`,
            ].map((dPath, idx) => (
              <path
                key={`p-vine-${idx}`}
                d={dPath}
                fill="none"
                stroke="#4A7A30"
                strokeWidth={1.15}
                strokeLinecap="round"
                className="pointer-events-none"
              />
            ))}
            {/* Creeping foliage dots along the left tabletop runners */}
            {[
              [-16, 3], [-28, 2], [-40, 4], [-52, 1],
              [-18, 10], [-30, 13], [-41, 15],
              [-19, -6], [-32, -5], [-40, -6],
              [14, 4],
            ].map(([dx, dy], idx) => (
              <ellipse
                key={`p-creep-${idx}`}
                cx={cx + dx}
                cy={cy + dy}
                rx={3.2}
                ry={2.1}
                fill={idx % 2 === 0 ? '#4B8630' : '#356E22'}
                stroke="#224916"
                strokeWidth={0.35}
                opacity={0.92}
                className="pointer-events-none"
              />
            ))}
            {/* Heart-shaped Pothos foliage clusters over the low ceramic bowl */}
            {leafAngles.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = idx % 2 === 0 ? r * 0.85 : r * 0.5;
              const lx = cx + Math.cos(rad) * dist;
              const ly = cy + Math.sin(rad) * dist;
              return (
                <ellipse
                  key={`p-leaf-${idx}`}
                  cx={lx}
                  cy={ly}
                  rx={3.4}
                  ry={2.4}
                  transform={`rotate(${deg} ${lx} ${ly})`}
                  fill={idx % 3 === 0 ? '#4B8630' : '#356E22'}
                  stroke="#224916"
                  strokeWidth={0.4}
                  opacity={0.94}
                  className="pointer-events-none"
                />
              );
            })}
          </>
        ) : (
          <>
            {/* Radial architectural Yucca sword leaves */}
            {leafAngles.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const len = idx % 2 === 0 ? r * 1.48 : r * 1.12;
              const perpX = -Math.sin(rad) * 2.2;
              const perpY = Math.cos(rad) * 2.2;
              const tipX = cx + Math.cos(rad) * len;
              const tipY = cy + Math.sin(rad) * len;
              const midX = cx + Math.cos(rad) * (len * 0.45);
              const midY = cy + Math.sin(rad) * (len * 0.45);
              return (
                <path
                  key={`y-leaf-${idx}`}
                  d={`M ${cx} ${cy} Q ${midX + perpX} ${midY + perpY} ${tipX} ${tipY} Q ${midX - perpX} ${midY - perpY} ${cx} ${cy} Z`}
                  fill={idx % 2 === 0 ? '#3B6E2A' : '#4E8236'}
                  stroke="#244718"
                  strokeWidth={0.45}
                  opacity={0.92}
                  className="pointer-events-none"
                />
              );
            })}
            {/* Dual Yucca trunks center dots */}
            <circle cx={cx - 4} cy={cy + 1} r={2.3} fill="#5B483B" className="pointer-events-none" />
            <circle cx={cx + 3.5} cy={cy - 1} r={2.8} fill="#4D3C31" className="pointer-events-none" />
          </>
        )}
      </g>
    );
  };

  const renderXbox = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={1.4}
          fill={isSelected ? '#374151' : '#191B1F'}
          stroke={isSelected ? '#D97706' : '#0B0C0E'}
          strokeWidth={isSelected ? 1.8 : 1.0}
        />
        {/* Signature concave circular top grille + Xbox Green accent dot */}
        <circle
          cx={cx}
          cy={cy}
          r={Math.min(w, d) * 0.36}
          fill="#0D0F12"
          stroke="#16A34A"
          strokeWidth={0.9}
          strokeDasharray="1.8 1.5"
          className="pointer-events-none"
        />
        <circle cx={cx} cy={cy} r={1.6} fill="#16A34A" opacity={0.85} className="pointer-events-none" />
      </g>
    );
  };

  const renderSpeaker = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;
    const isLeft = item.id.endsWith('-left');
    const toeDeg = isLeft ? -12 : 12;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g
        key={item.id}
        transform={`rotate(${toeDeg} ${cx} ${cy})`}
        className="cursor-pointer"
        onClick={handleClick}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={2.2}
          fill={isSelected ? '#D9BA94' : '#C6A781'}
          stroke={isSelected ? '#D97706' : '#7C603F'}
          strokeWidth={isSelected ? 1.8 : 1.0}
        />
        {/* Front black woofer baffle strip (+Y facing sofa) */}
        <line
          x1={x + 2.2}
          y1={y + d - 1.4}
          x2={x + w - 2.2}
          y2={y + d - 1.4}
          stroke="#191B1F"
          strokeWidth={2.0}
          strokeLinecap="round"
          className="pointer-events-none"
        />
        {/* Rear bass-reflex port circle */}
        <circle cx={cx} cy={y + 4.2} r={2.2} fill="#1C1917" opacity={0.65} className="pointer-events-none" />
        {/* Subtle L / R acoustic label */}
        <text
          x={cx}
          y={cy + 1.5}
          textAnchor="middle"
          fontSize="6.5"
          fontWeight={700}
          fill="#292524"
          opacity={0.85}
          className="pointer-events-none select-none"
        >
          {isLeft ? 'L' : 'R'}
        </text>
      </g>
    );
  };

  const renderRug = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Plush dark-blue shaggy VOLLERSLEV rug body underneath sofa & ottoman */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={3.5}
          fill={isSelected ? '#3B4A66' : '#283347'}
          fillOpacity={0.94}
          stroke={isSelected ? '#D97706' : '#161F2E'}
          strokeWidth={isSelected ? 2.0 : 1.1}
        />
        {/* Subtle inner shaggy fringe contour */}
        <rect
          x={x + 2.5}
          y={y + 2.5}
          width={w - 5}
          height={d - 5}
          rx={2.5}
          fill="none"
          stroke="#5C7296"
          strokeWidth={0.7}
          strokeDasharray="2.5 2.5"
          opacity={0.55}
          className="pointer-events-none"
        />
      </g>
    );
  };

  const renderSoundbar = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Smooth matte polymer rear half + fabric front half */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={2.2}
          fill={isSelected ? '#3B4252' : '#252932'}
          stroke={isSelected ? '#D97706' : '#111318'}
          strokeWidth={isSelected ? 1.8 : 1.0}
        />
        {/* Fabric front half (+Y facing living room) */}
        <rect
          x={x + 1.0}
          y={y + d * 0.46}
          width={w - 2.0}
          height={d * 0.5}
          rx={1.5}
          fill="#1B1E24"
          className="pointer-events-none"
        />
        {/* 5 centered top control dots */}
        {[-3.2, -1.6, 0, 1.6, 3.2].map((dx, idx) => (
          <circle
            key={`sb-dot-${idx}`}
            cx={cx + dx}
            cy={y + d * 0.45}
            r={0.55}
            fill="#94A3B8"
            className="pointer-events-none"
          />
        ))}
      </g>
    );
  };

  const renderLamp = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;
    const cx = x + w / 2;
    const cy = y + d / 2;
    const r = Math.min(w, d) / 2;
    const isMushroom = item.id.includes('mushroom');

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill={isSelected ? '#E2E8F0' : isMushroom ? '#C4CCD6' : '#CBD5E1'}
          stroke={isSelected ? '#D97706' : '#64748B'}
          strokeWidth={isSelected ? 1.8 : 1.0}
        />
        {isMushroom ? (
          <>
            {/* Satin stainless-steel dome reflection ring + chrome crown finial */}
            <circle
              cx={cx}
              cy={cy}
              r={r * 0.62}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={1.1}
              className="pointer-events-none"
            />
            <circle
              cx={cx}
              cy={cy}
              r={r * 0.16}
              fill="#F8FAFC"
              stroke="#64748B"
              strokeWidth={0.6}
              className="pointer-events-none"
            />
          </>
        ) : (
          <>
            {/* Glowing orange glass KÄLLARHALS silhouette */}
            <circle
              cx={cx}
              cy={cy}
              r={r * 0.58}
              fill="#F97316"
              stroke="#C2410C"
              strokeWidth={0.8}
              className="pointer-events-none"
            />
            <circle
              cx={cx}
              cy={cy}
              r={r * 0.24}
              fill="#FDE047"
              opacity={0.85}
              className="pointer-events-none"
            />
          </>
        )}
      </g>
    );
  };

  const renderDecor = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Invisible easy hit area */}
        <rect x={x} y={y} width={w} height={d} fill="transparent" />
        {/* Stack of 4 hardcover books on left */}
        <rect
          x={x + 2}
          y={y + 1.2}
          width={26.5}
          height={16.5}
          rx={1.2}
          fill={isSelected ? '#334155' : '#1A2740'}
          stroke={isSelected ? '#D97706' : '#0F172A'}
          strokeWidth={isSelected ? 1.5 : 0.8}
        />
        <rect
          x={x + 4}
          y={y + 2.4}
          width={22.5}
          height={14}
          rx={0.8}
          fill="#AE6D4B"
          stroke="#7C4A30"
          strokeWidth={0.6}
          className="pointer-events-none"
        />
        {/* Dark amber-glass candle jar on top of books */}
        <circle
          cx={x + 16.5}
          cy={y + 9.2}
          r={3.9}
          fill="#5C2D10"
          stroke="#2E1505"
          strokeWidth={0.7}
          className="pointer-events-none"
        />
        <circle
          cx={x + 16.5}
          cy={y + 9.2}
          r={2.5}
          fill="#F1EAD9"
          className="pointer-events-none"
        />
        {/* Leaning matte-black A4 photo frame on right against rear wall */}
        <rect
          x={x + 36.5}
          y={y + d - 5.2}
          width={23.4}
          height={4.2}
          rx={0.6}
          fill={isSelected ? '#D97706' : '#191B1F'}
          stroke="#090A0C"
          strokeWidth={0.7}
        />
      </g>
    );
  };

  const renderPainting = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        {/* Comfortable click target along the wall */}
        <rect x={x} y={y - 3} width={w} height={d + 6} fill="transparent" />
        {/* Gallery-wrapped cobalt canvas bar mounted flush on south wall */}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          rx={0.8}
          fill={isSelected ? '#2563EB' : '#0B4AA8'}
          stroke={isSelected ? '#D97706' : '#062C6B'}
          strokeWidth={isSelected ? 1.6 : 0.9}
        />
      </g>
    );
  };

  const renderMirror = (item: FurnitureItem) => {
    const isSelected = selectedFurnitureId === item.id;
    const { x, y, widthCm: w, depthCm: d } = item;

    const handleClick = (e: React.MouseEvent) => {
      if (isInteractingRef.current) return;
      e.stopPropagation();
      onSelectFurniture(item.id);
    };

    return (
      <g key={item.id} className="cursor-pointer" onClick={handleClick}>
        <rect x={x} y={y - 2} width={w} height={d + 4} fill="transparent" />
        {/* Leaning organic frameless mirror strip behind right mushroom lamp */}
        <rect
          x={x}
          y={y + d - 3.6}
          width={w}
          height={3.2}
          rx={1.4}
          fill={isSelected ? '#E0F2FE' : '#CBD5E1'}
          stroke={isSelected ? '#D97706' : '#334155'}
          strokeWidth={isSelected ? 1.5 : 0.85}
        />
      </g>
    );
  };

  const renderFurnitureItem = (item: FurnitureItem) => {
    if (item.kind === 'sofa') return renderSofa(item);
    if (item.kind === 'ottoman') return renderOttoman(item);
    if (item.kind === 'media-wall') return renderMediaWall(item);
    if (item.kind === 'tv') return renderTv(item);
    if (item.kind === 'laundry-cabinet') return renderLaundryCabinet(item);
    if (item.kind === 'console-shelf') return renderConsoleShelf(item);
    if (item.kind === 'entry-mat') return renderEntryMat(item);
    if (item.kind === 'rug') return renderRug(item);
    if (item.kind === 'turntable') return renderTurntable(item);
    if (item.kind === 'vinyl-rack') return renderVinylRack(item);
    if (item.kind === 'plant') return renderPlant(item);
    if (item.kind === 'xbox') return renderXbox(item);
    if (item.kind === 'speaker') return renderSpeaker(item);
    if (item.kind === 'soundbar') return renderSoundbar(item);
    if (item.kind === 'lamp') return renderLamp(item);
    if (item.kind === 'decor') return renderDecor(item);
    if (item.kind === 'painting') return renderPainting(item);
    if (item.kind === 'mirror') return renderMirror(item);
    return renderWardrobe(item);
  };

  return (
    <g data-layer="furniture-and-fixtures">
      {renderLivingCurtains2D()}
      {fixtures.map(renderFixture)}
      {furniture.map(renderFurnitureItem)}
    </g>
  );
});
