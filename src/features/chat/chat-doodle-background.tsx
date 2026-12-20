import { Circle, G, Path, Rect, Svg } from 'react-native-svg';
import { StyleSheet } from 'react-native';

const motifs = ['person', 'people', 'smile', 'heart', 'sun', 'moon', 'cloud', 'star', 'flower', 'leaf',
  'tree', 'house', 'bicycle', 'car', 'coffee', 'book', 'music', 'camera', 'phone', 'mail',
  'gift', 'umbrella', 'plane', 'cat', 'paw', 'fish', 'pizza', 'bulb', 'balloon', 'spark',
  'wallet', 'coin', 'receipt', 'chart', 'target'] as const;
type Motif = typeof motifs[number];

function random(index: number): number {
  let value = (index + 1) * 0x9e3779b1;
  value ^= value >>> 16;
  value = Math.imul(value, 0x85ebca6b);
  value ^= value >>> 13;
  return (value >>> 0) / 0x100000000;
}
const doodles = Array.from({ length: 14 }, (_, row) =>
  Array.from({ length: 8 }, (_, column) => ({
    kind: motifs[Math.floor(random((row * 8 + column) * 3) * motifs.length)],
    x: column * 49 + 4 + (row % 2) * 16 + Math.floor(random((row * 8 + column) * 3 + 1) * 8),
    y: row * 57 + 5 + Math.floor(random((row * 8 + column) * 3 + 2) * 10),
    rotation: Math.floor(random((row * 8 + column) * 7 + 5) * 36) - 18,
  }))
).flat();

function Doodle({ kind }: { kind: Motif }) {
  switch (kind) {
    case 'person': return <><Circle cx={18} cy={10} r={6} /><Path d="M7 33v-5a11 11 0 0 1 22 0v5M12 33V28m12 5v-5" /></>;
    case 'people': return <><Circle cx={12} cy={12} r={5} /><Circle cx={26} cy={12} r={5} /><Path d="M2 32v-4a10 10 0 0 1 19-4M16 32v-4a10 10 0 0 1 20 0v4" /></>;
    case 'smile': return <><Circle cx={18} cy={18} r={16} /><Circle cx={12} cy={14} r={1} /><Circle cx={24} cy={14} r={1} /><Path d="M10 22c3 7 13 7 16 0" /></>;
    case 'heart': return <Path d="M18 32 4 18C-4 9 9-1 18 10 27-1 40 9 32 18Z" />;
    case 'sun': return <><Circle cx={18} cy={18} r={7} /><Path d="M18 1v6m0 22v6M1 18h6m22 0h6M6 6l4 4m16 16 4 4M30 6l-4 4M10 26l-4 4" /></>;
    case 'moon': return <Path d="M29 29A16 16 0 0 1 7 7a16 16 0 1 0 22 22Z" />;
    case 'cloud': return <Path d="M9 29h20a7 7 0 0 0 0-14h-2A10 10 0 0 0 8 14a7.5 7.5 0 0 0 1 15Z" />;
    case 'star': return <Path d="m18 2 4.4 10.5L34 14l-9 8 2.5 12L18 28l-9.5 6L11 22l-9-8 11.6-1.5Z" />;
    case 'flower': return <><Circle cx={18} cy={18} r={4} /><Path d="M18 14c-9-13-15-3-5 3-13-3-13 9 0 6-10 8 0 15 5 3 5 12 15 5 5-3 13 3 13-9 0-6 10-6 4-16-5-3ZM18 26v9" /></>;
    case 'leaf': return <><Path d="M4 32C3 15 15 4 34 3c1 19-9 30-27 29Z" /><Path d="M6 31c8-9 15-15 25-22" /></>;
    case 'tree': return <><Path d="M18 28v7M5 26l6-8H8l10-16 10 16h-3l6 8Z" /><Path d="M11 35h14" /></>;
    case 'house': return <><Path d="m2 17 16-14 16 14v17H2Z" /><Path d="M12 34V22h12v12" /></>;
    case 'bicycle': return <><Circle cx={8} cy={27} r={7} /><Circle cx={29} cy={27} r={7} /><Path d="m8 27 7-13 7 13H8m7-13h6m1 13 7-14h-6" /></>;
    case 'car': return <><Path d="M4 15 8 7h20l4 8 2 4v10H2V19Zm0 0h28M8 29v4m20-4v4" /><Circle cx={9} cy={23} r={2} /><Circle cx={27} cy={23} r={2} /></>;
    case 'coffee': return <><Path d="M4 12h23v12a9 9 0 0 1-9 9h-5a9 9 0 0 1-9-9Zm23 2h3a5 5 0 0 1 0 10h-3M2 34h28M10 3v5m9-5v5" /></>;
    case 'book': return <><Path d="M18 7C11 3 5 3 2 5v26c4-2 10-2 16 2 6-4 12-4 16-2V5c-3-2-9-2-16 2Zm0 0v26" /><Path d="M7 13h6m10 0h6" /></>;
    case 'music': return <><Path d="M13 28V8l19-4v20M13 12l19-4" /><Circle cx={8} cy={29} r={5} /><Circle cx={27} cy={25} r={5} /></>;
    case 'camera': return <><Rect x={2} y={9} width={32} height={24} rx={4} /><Circle cx={18} cy={21} r={7} /><Path d="m10 9 3-5h10l3 5" /></>;
    case 'phone': return <><Rect x={9} y={2} width={18} height={33} rx={4} /><Path d="M14 7h8m-6 23h4" /></>;
    case 'mail': return <><Rect x={2} y={7} width={32} height={23} rx={3} /><Path d="m3 10 15 12 15-12" /></>;
    case 'gift': return <><Rect x={3} y={14} width={30} height={21} rx={2} /><Path d="M1 14h34M18 14v21M18 14C7 13 7 4 13 4c4 0 5 6 5 10Zm0 0C29 13 29 4 23 4c-4 0-5 6-5 10Z" /></>;
    case 'umbrella': return <Path d="M2 19a16 16 0 0 1 32 0H2Zm16 0v11a5 5 0 0 0 10 0" />;
    case 'plane': return <Path d="m2 19 32-15-8 29-8-9-8 6 2-11Zm10 0L34 4M18 24l16-20" />;
    case 'cat': return <><Path d="M5 15V3l9 7a15 15 0 0 1 8 0l9-7v12a14 14 0 1 1-26 0Z" /><Path d="M12 19h1m10 0h1m-6 5-2 2 2 2 2-2-2-2Zm-6 6-8 2m8-5-8-1m20 6 8 2m-8-5 8-1" /></>;
    case 'paw': return <><Circle cx={7} cy={10} r={3} /><Circle cx={16} cy={6} r={3} /><Circle cx={26} cy={8} r={3} /><Circle cx={33} cy={16} r={3} /><Path d="M18 16c-6 0-7 8-12 12-4 5 1 9 6 7l6-3 6 3c6 2 10-3 6-8-4-5-6-11-12-11Z" /></>;
    case 'fish': return <><Path d="M27 18 35 8v20l-8-10C20 7 7 10 2 18c5 8 18 11 25 0Z" /><Circle cx={10} cy={16} r={1} /></>;
    case 'pizza': return <><Path d="M3 4c10-4 20-4 30 0L18 34Zm0 0c10 7 20 7 30 0" /><Circle cx={15} cy={14} r={2} /><Circle cx={23} cy={19} r={2} /></>;
    case 'bulb': return <><Path d="M10 24a14 14 0 1 1 16 0l-2 5H12Zm3 5h10m-9 4h8" /></>;
    case 'balloon': return <><Path d="M18 2C6 2 5 16 9 23c2 4 6 6 9 6s7-2 9-6C31 16 30 2 18 2Zm-3 27h6m-3 0c-4 3 5 3 0 7" /></>;
    case 'wallet':
      return <><Rect x={1} y={5} width={32} height={24} rx={5} /><Path d="M23 12h14v10H23a4 4 0 0 1 0-10Z" /><Circle cx={28} cy={17} r={1.5} /></>;
    case 'coin':
      return <><Circle cx={17} cy={17} r={15} /><Circle cx={17} cy={17} r={10} /><Path d="M17 10v14m-4-11h6a3 3 0 0 1 0 6h-6" /></>;
    case 'receipt':
      return <><Path d="M4 2h27v33l-5-3-5 3-5-3-5 3-5-3-2 2V2Z" /><Path d="M10 11h15M10 17h11M10 24h15" /></>;
    case 'chart':
      return <><Path d="M3 31h33M7 26v-8h6v8M17 26V9h6v17M27 26V4h6v22" /><Path d="m5 12 9-7 8 4 11-7" /></>;
    case 'target':
      return <><Circle cx={18} cy={18} r={16} /><Circle cx={18} cy={18} r={10} /><Circle cx={18} cy={18} r={3} /><Path d="m20 16 12-12" /></>;
    case 'spark':
      return <><Path d="M17 1v32M1 17h32M7 7l20 20M27 7 7 27" /><Circle cx={17} cy={17} r={3} /></>;
  }
}

export function ChatDoodleBackground({ color, opacity }: { color: string; opacity: number }) {
  return <Svg pointerEvents="none" style={styles.background} width="100%" height="100%" viewBox="0 0 390 800" preserveAspectRatio="xMidYMid slice">
    <G fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" opacity={opacity}>
      {doodles.map(({ kind, x, y, rotation }, index) =>
        <G key={index} transform={`translate(${x} ${y}) rotate(${rotation}) scale(0.8)`}><Doodle kind={kind} /></G>)}
    </G>
  </Svg>;
}

const styles = StyleSheet.create({
  background: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
