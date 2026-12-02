import React from 'react';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Stop,
} from 'react-native-svg';

/**
 * Vector emblem matching the Bug Passport hexagonal brushed-titanium & optical aperture launcher icon.
 */
export function BugPassportLogo({ size = 48 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id="bpTitaniumBevel" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#F1F5F9" />
          <Stop offset="35%" stopColor="#94A3B8" />
          <Stop offset="70%" stopColor="#475569" />
          <Stop offset="100%" stopColor="#CBD5E1" />
        </LinearGradient>
        <LinearGradient id="bpCoreGlass" x1="15%" y1="5%" x2="85%" y2="95%">
          <Stop offset="0%" stopColor="#162544" />
          <Stop offset="55%" stopColor="#091122" />
          <Stop offset="100%" stopColor="#040813" />
        </LinearGradient>
        <LinearGradient id="bpCyanPulse" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#67E8F9" />
          <Stop offset="55%" stopColor="#38BDF8" />
          <Stop offset="100%" stopColor="#2563EB" />
        </LinearGradient>
      </Defs>

      {/* Outer Titanium Hexagonal Seal */}
      <Polygon
        points="60,6 107,33 107,87 60,114 13,87 13,33"
        fill="url(#bpTitaniumBevel)"
      />
      {/* Dark Recessed Lip */}
      <Polygon
        points="60,12 101.5,36 101.5,84 60,108 18.5,84 18.5,36"
        fill="#0B1324"
      />
      {/* Obsidian Sapphire Interior */}
      <Polygon
        points="60,15 99,37.5 99,82.5 60,105 21,82.5 21,37.5"
        fill="url(#bpCoreGlass)"
        stroke="#3B82F6"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />

      {/* Precision Radar / Circuit Rings */}
      <Circle
        cx="60"
        cy="60"
        r="32"
        fill="none"
        stroke="#3B82F6"
        strokeOpacity="0.32"
        strokeWidth="1.1"
        strokeDasharray="6 4"
      />
      <Circle
        cx="60"
        cy="60"
        r="21"
        fill="none"
        stroke="#94A3B8"
        strokeOpacity="0.7"
        strokeWidth="1.6"
      />

      {/* Optical Crosshair Axes */}
      <G stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round">
        <Line x1="60" y1="22" x2="60" y2="35" />
        <Line x1="60" y1="85" x2="60" y2="98" />
        <Line x1="22" y1="60" x2="35" y2="60" />
        <Line x1="85" y1="60" x2="98" y2="60" />
      </G>

      {/* Stylized Diagnostic Bug + Shutter Aperture */}
      <G>
        {/* Antennae */}
        <Line x1="56" y1="45" x2="53" y2="40" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
        <Line x1="64" y1="45" x2="67" y2="40" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
        {/* Articulated Legs */}
        <Path
          d="M49,53 L43,49 M48,60 L41,60 M49,67 L43,71 M71,53 L77,49 M72,60 L79,60 M71,67 L77,71"
          stroke="#94A3B8"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Body Shell */}
        <Path
          d="M52.5,47.5 C54.5,44 65.5,44 67.5,47.5 C71.5,52 72,67 66.5,73 C62.8,76.8 57.2,76.8 53.5,73 C48,67 48.5,52 52.5,47.5 Z"
          fill="#0F172A"
          stroke="#CBD5E1"
          strokeWidth="1.5"
        />
        {/* Glowing Aperture Core */}
        <Circle cx="60" cy="61" r="8.5" fill="url(#bpCyanPulse)" />
        <Circle cx="60" cy="61" r="4" fill="#061021" />
        <Path
          d="M60,52.8 L63.5,58 M67.2,59 L62.2,63 M62.5,68.5 L57.5,64 M53.5,63.5 L57.5,58"
          stroke="#061021"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}
