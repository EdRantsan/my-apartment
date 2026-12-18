import React from 'react';

interface CanvasSvgDefsProps {
  gridStep: number;
  gridMajorStep: number;
}

export const CanvasSvgDefs = React.memo(function CanvasSvgDefs({
  gridStep,
  gridMajorStep,
}: CanvasSvgDefsProps) {
  return (
    <defs>
      {/* Infinite 2-level architectural coordinate grid via SVG <pattern> (2 DOM nodes total!) */}
      <pattern id="grid-minor" width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
        <path
          d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`}
          fill="none"
          stroke="#E6E2D7"
          strokeWidth={0.75}
          vectorEffect="non-scaling-stroke"
        />
      </pattern>
      <pattern id="grid-major" width={gridMajorStep} height={gridMajorStep} patternUnits="userSpaceOnUse">
        <rect width={gridMajorStep} height={gridMajorStep} fill="url(#grid-minor)" />
        <path
          d={`M ${gridMajorStep} 0 L 0 0 0 ${gridMajorStep}`}
          fill="none"
          stroke="#D4CFC2"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </pattern>

      {/* 45° Architectural diagonal hatch for engineering shafts */}
      <pattern
        id="shaft-hatch"
        width="8"
        height="8"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="8" height="8" fill="#E7E5DF" />
        <line x1="0" y1="0" x2="0" y2="8" stroke="#A8A29E" strokeWidth="1.2" />
      </pattern>

      {/* Subtle balcony tile pattern (2D architectural plan) */}
      <pattern id="balcony-grid" width="25" height="25" patternUnits="userSpaceOnUse">
        <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#DCD8CE" strokeWidth="0.6" />
      </pattern>

      {/* IKEA RUNNEN 605.184.86 outdoor acacia decking (30x30 cm tile = 2x2 basketweave of 3 slats) */}
      <pattern id="balcony-runnen-acacia" width="30" height="30" patternUnits="userSpaceOnUse">
        <rect width="30" height="30" fill="#2A2622" />
        {/* Top-left 15x15 quadrant: 3 horizontal acacia slats */}
        <rect x="0.6" y="0.6" width="13.8" height="4.2" rx="0.3" fill="#9A6C3F" />
        <rect x="0.6" y="5.4" width="13.8" height="4.2" rx="0.3" fill="#A97948" />
        <rect x="0.6" y="10.2" width="13.8" height="4.2" rx="0.3" fill="#8C6036" />
        {/* Top-right 15x15 quadrant: 3 vertical acacia slats */}
        <rect x="15.6" y="0.6" width="4.2" height="13.8" rx="0.3" fill="#A47444" />
        <rect x="20.4" y="0.6" width="4.2" height="13.8" rx="0.3" fill="#8E6238" />
        <rect x="25.2" y="0.6" width="4.2" height="13.8" rx="0.3" fill="#9E7041" />
        {/* Bottom-left 15x15 quadrant: 3 vertical acacia slats */}
        <rect x="0.6" y="15.6" width="4.2" height="13.8" rx="0.3" fill="#906439" />
        <rect x="5.4" y="15.6" width="4.2" height="13.8" rx="0.3" fill="#AB7B4A" />
        <rect x="10.2" y="15.6" width="4.2" height="13.8" rx="0.3" fill="#976A3D" />
        {/* Bottom-right 15x15 quadrant: 3 horizontal acacia slats */}
        <rect x="15.6" y="15.6" width="13.8" height="4.2" rx="0.3" fill="#A27343" />
        <rect x="15.6" y="20.4" width="13.8" height="4.2" rx="0.3" fill="#8B5F35" />
        <rect x="15.6" y="25.2" width="13.8" height="4.2" rx="0.3" fill="#A77847" />
      </pattern>

      {/* Subtle kitchen niche tint */}
      <pattern
        id="niche-tint"
        width="10"
        height="10"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-45)"
      >
        <line x1="0" y1="0" x2="0" y2="10" stroke="#D97706" strokeWidth="0.7" strokeOpacity="0.22" />
      </pattern>

      {/* Photographic Parky Pro Natural Oak parquet (4 horizontal 19 cm planks = 76 cm) */}
      <pattern id="finish-oak-parquet" width="95" height="76" patternUnits="userSpaceOnUse">
        <rect width="95" height="76" fill="#CFA56F" />
        <image
          href={`${import.meta.env.BASE_URL}textures/parquet-natural-oak.webp`}
          x="0"
          y="0"
          width="76"
          height="95"
          preserveAspectRatio="none"
          transform="translate(95, 0) rotate(90)"
        />
      </pattern>

      {/* Hallway Tile Tuscania Eterea Avorio 61×61 cm (real photograph + delicate white grout) */}
      <pattern
        id="finish-tile-hall"
        width="61"
        height="61"
        patternUnits="userSpaceOnUse"
        patternTransform="translate(554.5, 596.6)"
      >
        <rect width="61" height="61" fill="#EAE3D5" />
        <image
          href={`${import.meta.env.BASE_URL}textures/eterea-avorio.webp`}
          x="0"
          y="0"
          width="61"
          height="61"
          preserveAspectRatio="none"
        />
        <path d="M 61 0 L 0 0 0 61" fill="none" stroke="#FAF8F3" strokeWidth="0.9" strokeOpacity="0.88" />
      </pattern>

      {/* Bathroom Floor Tile Eterea Avorio 60×60 cm (real photograph + delicate white grout) */}
      <pattern
        id="finish-tile-bath"
        width="60"
        height="60"
        patternUnits="userSpaceOnUse"
        patternTransform="translate(554.5, 794.1)"
      >
        <rect width="60" height="60" fill="#E8E1D4" />
        <image
          href={`${import.meta.env.BASE_URL}textures/eterea-avorio.webp`}
          x="0"
          y="0"
          width="60"
          height="60"
          preserveAspectRatio="none"
        />
        <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#FAF8F3" strokeWidth="0.9" strokeOpacity="0.88" />
      </pattern>
    </defs>
  );
});
