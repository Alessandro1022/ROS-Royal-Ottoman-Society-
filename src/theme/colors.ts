// Färgpaletter inspirerade av Topkapı, İznik-kakel och osmanska manuskript.

export interface Palette {
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  gold: string;
  goldSoft: string;
  onGold: string;
  iznik: string;
  turquoise: string;
  success: string;
  warning: string;
  danger: string;
  onDanger: string;
  bubbleMine: string;
  bubbleMineText: string;
  bubbleMineMeta: string;
  bubbleTheirs: string;
  bubbleTheirsText: string;
  bubbleTheirsMeta: string;
  chatBackground: string;
  pattern: string;
  overlay: string;
  skeleton: string;
  tabBar: string;
  input: string;
  placeholder: string;
  readReceipt: string;
  senderColors: string[];
}

export const lightPalette: Palette = {
  background: '#F5EEDF',
  surface: '#FFFBF3',
  surfaceAlt: '#F0E6D2',
  surfaceRaised: '#FFFDF8',
  border: '#E5D6B8',
  borderStrong: '#CDB27E',
  text: '#2B1D14',
  textMuted: '#6F5B45',
  textSubtle: '#9A8669',
  primary: '#8E1B2C',
  primaryPressed: '#6E1220',
  onPrimary: '#FFF7E8',
  gold: '#B8892E',
  goldSoft: '#EAD39A',
  onGold: '#2B1D14',
  iznik: '#1D4E89',
  turquoise: '#1F8A88',
  success: '#2F7D4F',
  warning: '#B7791F',
  danger: '#B3261E',
  onDanger: '#FFFFFF',
  bubbleMine: '#8E1B2C',
  bubbleMineText: '#FFF7E8',
  bubbleMineMeta: 'rgba(255, 247, 232, 0.72)',
  bubbleTheirs: '#FFFBF3',
  bubbleTheirsText: '#2B1D14',
  bubbleTheirsMeta: '#8C7A62',
  chatBackground: '#EFE5D1',
  pattern: '#1D4E89',
  overlay: 'rgba(28, 18, 10, 0.45)',
  skeleton: '#E9DDC5',
  tabBar: '#FFFBF3',
  input: '#FFFDF8',
  placeholder: '#A8957A',
  readReceipt: '#E2B65A',
  senderColors: ['#1D4E89', '#1F8A88', '#8E1B2C', '#7A4E12', '#5B3A8E', '#2F7D4F', '#A0522D', '#3D6B7A'],
};

export const darkPalette: Palette = {
  background: '#0E1424',
  surface: '#151D31',
  surfaceAlt: '#1C2640',
  surfaceRaised: '#1F2A46',
  border: '#28344F',
  borderStrong: '#6F5B32',
  text: '#F3E9D6',
  textMuted: '#B4A487',
  textSubtle: '#80745F',
  primary: '#C23B4C',
  primaryPressed: '#A32D3D',
  onPrimary: '#FFF7E8',
  gold: '#D6B060',
  goldSoft: '#5A4A28',
  onGold: '#1A1208',
  iznik: '#5B8FD0',
  turquoise: '#3CB6B0',
  success: '#5CB882',
  warning: '#E0A645',
  danger: '#E5675E',
  onDanger: '#1A0A08',
  bubbleMine: '#7A1A29',
  bubbleMineText: '#FCEFD9',
  bubbleMineMeta: 'rgba(252, 239, 217, 0.66)',
  bubbleTheirs: '#1F2A46',
  bubbleTheirsText: '#F3E9D6',
  bubbleTheirsMeta: '#9C8F78',
  chatBackground: '#0B1120',
  pattern: '#D6B060',
  overlay: 'rgba(0, 0, 0, 0.6)',
  skeleton: '#1F2A46',
  tabBar: '#121A2C',
  input: '#1A2339',
  placeholder: '#7C705C',
  readReceipt: '#E2B65A',
  senderColors: ['#7FB0EA', '#5FD1C9', '#EE8A95', '#E8B96A', '#B9A1F0', '#7FD39F', '#E59C77', '#8FC3D2'],
};
