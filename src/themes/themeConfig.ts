import { ThemeId, SiteSettings } from '../types';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  description: string;
  swatches: [string, string, string];
  light: {
    bg: string;
    surface: string;
    surfaceSubtle: string;
    text: string;
    textMuted: string;
    border: string;
    accent: string;
    accentText: string;
    accentSoft: string;
  };
  dark: {
    bg: string;
    surface: string;
    surfaceSubtle: string;
    text: string;
    textMuted: string;
    border: string;
    accent: string;
    accentText: string;
    accentSoft: string;
  };
  displayFont: string;
  bodyFont: string;
  radiusCard: string;
  radiusButton: string;
  defaultPattern: 'none' | 'dots' | 'grid' | 'paper' | 'waves';
  defaultEffect: 'none' | 'petals' | 'sparkles' | 'clouds' | 'paper';
}

export const THEME_PRESETS: Record<ThemeId, ThemePreset> = {
  pastel: {
    id: 'pastel',
    name: 'Thanh xuân pastel',
    subtitle: 'Nhẹ nhàng, trong trẻo sắc trời & hồng phấn',
    description: 'Tông trắng kem thanh khiết, sắc xanh trời dịu nhẹ và điểm nhấn hồng cánh sen mềm mại.',
    swatches: ['#F9F8FC', '#E8F1FA', '#D95B82'],
    light: {
      bg: '#FAF9FC',
      surface: '#FFFFFF',
      surfaceSubtle: '#F3F0F7',
      text: '#1F1B24',
      textMuted: '#635B6E',
      border: '#E7E1EE',
      accent: '#C94E77',
      accentText: '#FFFFFF',
      accentSoft: '#FCEEF3',
    },
    dark: {
      bg: '#141219',
      surface: '#1D1A24',
      surfaceSubtle: '#262230',
      text: '#F5F2F8',
      textMuted: '#B2A8BE',
      border: '#322C3E',
      accent: '#E97EA1',
      accentText: '#1A1116',
      accentSoft: '#35202A',
    },
    displayFont: '"Playfair Display", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    radiusCard: '16px',
    radiusButton: '12px',
    defaultPattern: 'dots',
    defaultEffect: 'petals',
  },
  diary: {
    id: 'diary',
    name: 'Nhật ký học trò',
    subtitle: 'Trang giấy vở kẻ ngang & mực tím học trò',
    description: 'Cảm hứng từ cuốn sổ lưu bút viết tay với giấy kem ấm, nét chữ mềm mại và sắc mực xanh tím.',
    swatches: ['#FDFBF5', '#F4EFE1', '#4F46A5'],
    light: {
      bg: '#FDFBF5',
      surface: '#FFFEFA',
      surfaceSubtle: '#F5F0E3',
      text: '#23201A',
      textMuted: '#666052',
      border: '#E6DFCE',
      accent: '#4F46A5',
      accentText: '#FFFFFF',
      accentSoft: '#EEEDFA',
    },
    dark: {
      bg: '#161512',
      surface: '#1F1D18',
      surfaceSubtle: '#29261F',
      text: '#F6F3EB',
      textMuted: '#B7B0A0',
      border: '#363228',
      accent: '#8D86E8',
      accentText: '#121024',
      accentSoft: '#25233D',
    },
    displayFont: '"Playfair Display", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    radiusCard: '10px',
    radiusButton: '8px',
    defaultPattern: 'grid',
    defaultEffect: 'paper',
  },
  vintage: {
    id: 'vintage',
    name: 'Vintage hoài niệm',
    subtitle: 'Sắc ảnh phim 35mm & hương mùa hạ cũ',
    description: 'Tông giấy ảnh cổ điển, màu nâu trầm ấm áp của bảng gỗ và sắc đỏ phượng vĩ hoài niệm.',
    swatches: ['#F6F1E7', '#EAE1D0', '#9A3F2B'],
    light: {
      bg: '#F6F1E7',
      surface: '#FBF8F1',
      surfaceSubtle: '#ECE4D4',
      text: '#2A211B',
      textMuted: '#6A5B4E',
      border: '#DDD2BE',
      accent: '#9A3F2B',
      accentText: '#FFFFFF',
      accentSoft: '#F4E5E0',
    },
    dark: {
      bg: '#171310',
      surface: '#211B17',
      surfaceSubtle: '#2C241E',
      text: '#F4ECE2',
      textMuted: '#B8A899',
      border: '#3C3129',
      accent: '#D97B62',
      accentText: '#1E110C',
      accentSoft: '#3A231B',
    },
    displayFont: '"Playfair Display", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    radiusCard: '6px',
    radiusButton: '4px',
    defaultPattern: 'paper',
    defaultEffect: 'none',
  },
  bluesky: {
    id: 'bluesky',
    name: 'Blue Sky – Bầu trời tuổi trẻ',
    subtitle: 'Trong vắt như bầu trời tháng Năm sân trường',
    description: 'Không gian thoáng đãng, sắc xanh da trời tươi sáng và bố cục hiện đại tràn đầy năng lượng.',
    swatches: ['#F4F9FD', '#E4F0FA', '#1D6EC2'],
    light: {
      bg: '#F4F9FD',
      surface: '#FFFFFF',
      surfaceSubtle: '#E8F2FA',
      text: '#132030',
      textMuted: '#51657C',
      border: '#D6E4F0',
      accent: '#1B68B8',
      accentText: '#FFFFFF',
      accentSoft: '#E5F1FC',
    },
    dark: {
      bg: '#0E151E',
      surface: '#15202D',
      surfaceSubtle: '#1D2B3C',
      text: '#EDF4FB',
      textMuted: '#9CB1C9',
      border: '#283A4E',
      accent: '#5CA9F2',
      accentText: '#0A1726',
      accentSoft: '#162C44',
    },
    displayFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    radiusCard: '14px',
    radiusButton: '10px',
    defaultPattern: 'waves',
    defaultEffect: 'clouds',
  },
  yearbook: {
    id: 'yearbook',
    name: 'Yearbook hiện đại',
    subtitle: 'Tạp chí kỷ yếu biên tập tinh giản & sắc nét',
    description: 'Bố cục editorial tối giản lấy hình ảnh làm trung tâm, kiểu chữ sắc sảo và tương phản cao.',
    swatches: ['#F8F8F7', '#EDEDEB', '#18181B'],
    light: {
      bg: '#F8F8F7',
      surface: '#FFFFFF',
      surfaceSubtle: '#EFEFED',
      text: '#141416',
      textMuted: '#5C5C64',
      border: '#E2E2DF',
      accent: '#18181B',
      accentText: '#FFFFFF',
      accentSoft: '#ECECEF',
    },
    dark: {
      bg: '#0E0E10',
      surface: '#17171A',
      surfaceSubtle: '#222226',
      text: '#F5F5F7',
      textMuted: '#A1A1AA',
      border: '#2D2D33',
      accent: '#F4F4F5',
      accentText: '#111114',
      accentSoft: '#27272C',
    },
    displayFont: '"Playfair Display", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    radiusCard: '12px',
    radiusButton: '8px',
    defaultPattern: 'none',
    defaultEffect: 'sparkles',
  },
};

export const THEME_LIST: ThemePreset[] = [
  THEME_PRESETS.pastel,
  THEME_PRESETS.diary,
  THEME_PRESETS.vintage,
  THEME_PRESETS.bluesky,
  THEME_PRESETS.yearbook,
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  themeId: 'pastel',
  customBgColor: '',
  customTextColor: '',
  customAccentColor: '',
  decorativeEffect: 'petals',
  backgroundPattern: 'dots',
  coverUrl: '/src/assets/images/hero_class_cover_1797149724994.jpg',
  previousCoverUrl: '/src/assets/images/class_portrait_group_1797149726046.jpg',
  coverZoom: 1,
  coverPosX: 50,
  coverPosY: 45,
  classGroupPhotoUrl: '/src/assets/images/class_portrait_group_1797149726046.jpg',
  openingDate: '2023-09-05',
  slogan: 'Thanh xuân ấy, chúng ta đã từng có nhau',
  allowAnonymousPosts: true,
  inviteCode: 'A2K62',
};

export function applyThemeVariables(settings: SiteSettings, isDark: boolean) {
  const preset = THEME_PRESETS[settings.themeId] || THEME_PRESETS.pastel;
  const palette = isDark ? preset.dark : preset.light;
  const root = document.documentElement;

  root.style.setProperty('--a2-bg', !isDark && settings.customBgColor ? settings.customBgColor : palette.bg);
  root.style.setProperty('--a2-surface', palette.surface);
  root.style.setProperty('--a2-surface-subtle', palette.surfaceSubtle);
  root.style.setProperty('--a2-text', !isDark && settings.customTextColor ? settings.customTextColor : palette.text);
  root.style.setProperty('--a2-text-muted', palette.textMuted);
  root.style.setProperty('--a2-border', palette.border);
  root.style.setProperty('--a2-accent', settings.customAccentColor || palette.accent);
  root.style.setProperty('--a2-accent-text', palette.accentText);
  root.style.setProperty('--a2-accent-soft', palette.accentSoft);
  root.style.setProperty('--a2-font-display', preset.displayFont);
  root.style.setProperty('--a2-font-body', preset.bodyFont);
  root.style.setProperty('--a2-radius-card', preset.radiusCard);
  root.style.setProperty('--a2-radius-btn', preset.radiusButton);
}
