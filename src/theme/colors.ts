// Modern, ren palett med osmanska rötter: karmosinröd (sultanens färg)
// som accent, İznik-turkos för egna meddelanden och guld för detaljer.

export interface Palette {
  background: string;
  /** Basfärgen under İznik-mönstret i flikarna. */
  backdrop: string;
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
  primarySoft: string;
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
  /** Mjuka bakgrunder för initialer i avatarer (samma ordning som avatarText). */
  avatarBackgrounds: string[];
  avatarText: string[];
}

export const lightPalette: Palette = {
  background: '#FFFFFF',
  backdrop: '#F3F1EC',
  surface: '#FFFFFF',
  surfaceAlt: '#F2F3F5',
  surfaceRaised: '#FFFFFF',
  border: '#E7E8EC',
  borderStrong: '#D2D5DB',
  text: '#111418',
  textMuted: '#5D6570',
  textSubtle: '#8B929C',
  primary: '#9E1B32',
  primaryPressed: '#80152A',
  primarySoft: '#FBEAED',
  onPrimary: '#FFFFFF',
  gold: '#B88A2E',
  goldSoft: '#F7EDD6',
  onGold: '#2B1D14',
  iznik: '#1D5FA8',
  turquoise: '#13857C',
  success: '#1E9E5A',
  warning: '#C98A12',
  danger: '#D92D20',
  onDanger: '#FFFFFF',
  bubbleMine: '#D8F3EC',
  bubbleMineText: '#111418',
  bubbleMineMeta: '#5A7A72',
  bubbleTheirs: '#FFFFFF',
  bubbleTheirsText: '#111418',
  bubbleTheirsMeta: '#8B929C',
  chatBackground: '#F3EEE6',
  pattern: '#A8865A',
  overlay: 'rgba(10, 12, 16, 0.42)',
  skeleton: '#EEF0F3',
  tabBar: '#FFFFFF',
  input: '#F2F3F5',
  placeholder: '#99A0A9',
  readReceipt: '#2B96E0',
  senderColors: ['#C2185B', '#1E78C8', '#00897B', '#E65100', '#7B3FA8', '#2E7D32', '#8D5A3B', '#3949AB'],
  avatarBackgrounds: ['#FBE3E7', '#DCEBFA', '#D9F2EC', '#FCE8D8', '#ECE3F7', '#DFF1E0', '#F3E7DC', '#E1E5F7'],
  avatarText: ['#9E1B32', '#1E5FA8', '#0E7066', '#B44A0C', '#6A35A0', '#2E7D32', '#7A4A2E', '#34419E'],
};

export const darkPalette: Palette = {
  background: '#0B1220',
  backdrop: '#0B1220',
  surface: '#111A2B',
  surfaceAlt: '#182338',
  surfaceRaised: '#1A2540',
  border: '#22304A',
  borderStrong: '#30405F',
  text: '#EEF1F6',
  textMuted: '#A3ADBD',
  textSubtle: '#6F7A8C',
  primary: '#E5546A',
  primaryPressed: '#C8445A',
  primarySoft: '#3A1A24',
  onPrimary: '#FFFFFF',
  gold: '#D9B45F',
  goldSoft: '#3A3020',
  onGold: '#1A1208',
  iznik: '#5B9BE0',
  turquoise: '#3CC2B4',
  success: '#3DBE7A',
  warning: '#E3A63B',
  danger: '#F0645A',
  onDanger: '#1A0A08',
  bubbleMine: '#0F5A50',
  bubbleMineText: '#F1FFFB',
  bubbleMineMeta: 'rgba(241, 255, 251, 0.64)',
  bubbleTheirs: '#1B2638',
  bubbleTheirsText: '#EEF1F6',
  bubbleTheirsMeta: '#8C97A8',
  chatBackground: '#0A101C',
  pattern: '#D9B45F',
  overlay: 'rgba(0, 0, 0, 0.62)',
  skeleton: '#1A2540',
  tabBar: '#0F1828',
  input: '#182338',
  placeholder: '#6E7A8C',
  readReceipt: '#53BDEB',
  senderColors: ['#F48FB1', '#64B5F6', '#4DD0C1', '#FF9E6B', '#CE93D8', '#81C784', '#D7B49E', '#9FA8DA'],
  avatarBackgrounds: ['#3A1A24', '#16304D', '#11372F', '#3D2614', '#2C2142', '#1B3622', '#33261C', '#1F2547'],
  avatarText: ['#F59AAA', '#8EC1F5', '#6FDCCB', '#F7B27E', '#C9A8F0', '#94D79A', '#D9B79C', '#A9B4F2'],
};
