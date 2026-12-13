export type UserRole = 'admin' | 'member' | 'guest';

export type NavSection =
  | 'home'
  | 'members'
  | 'seating'
  | 'emotions'
  | 'albums'
  | 'videos'
  | 'timeline'
  | 'future'
  | 'events'
  | 'settings';

export type ThemeId = 'pastel' | 'diary' | 'vintage' | 'bluesky' | 'yearbook';
export type DecorativeEffect = 'none' | 'petals' | 'sparkles' | 'clouds' | 'paper';
export type BackgroundPattern = 'none' | 'dots' | 'grid' | 'paper' | 'waves';

export interface SiteSettings {
  themeId: ThemeId;
  customBgColor?: string;
  customTextColor?: string;
  customAccentColor?: string;
  decorativeEffect: DecorativeEffect;
  backgroundPattern: BackgroundPattern;
  coverUrl: string;
  previousCoverUrl?: string;
  coverZoom: number;
  coverPosX: number;
  coverPosY: number;
  classGroupPhotoUrl?: string;
  openingDate: string;
  slogan: string;
  allowAnonymousPosts: boolean;
  inviteCode: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  joinedWithCode: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReactionCounts {
  heart: number;
  laugh: number;
  love: number;
  sad: number;
  star: number;
}

export type ReactionKey = keyof ReactionCounts;

export interface MemberProfile {
  id: string;
  fullName: string;
  nickname?: string;
  birthDate?: string;
  gender?: string;
  hobbies?: string;
  dream?: string;
  favoriteQuote?: string;
  memorableStory?: string;
  messageToClass?: string;
  avatarUrl?: string;
  avatarColor?: string;
  ownerUid?: string;
  shareContactWithMembers?: boolean;
  isPublic: boolean;
  orderIndex?: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface MemberPrivateContact {
  ownerUid: string;
  phone?: string;
  email?: string;
  address?: string;
  shareWithMembers: boolean;
  updatedAt?: unknown;
}

export interface DeskUnit {
  id: string;
  row: number;
  col: number;
  label?: string;
  seatLeftMemberId: string | null;
  seatRightMemberId: string | null;
}

export interface SeatingChart {
  id: string;
  grade: 10 | 11 | 12;
  versionName: string;
  rows: number;
  cols: number;
  teacherPosition: 'top-left' | 'top-center' | 'top-right' | 'bottom-center';
  boardPosition: 'top' | 'bottom';
  desks: DeskUnit[];
  isPublic: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export type PostCategory =
  | 'tam-su'
  | 'thu-ban-be'
  | 'tri-an-thay-co'
  | 'ky-niem'
  | 'gui-tuong-lai';

export type PaperStyle = 'handwritten' | 'lined' | 'vintage';

export interface EmotionPost {
  id: string;
  authorUid: string;
  authorName: string;
  isAnonymous: boolean;
  category: PostCategory;
  paperStyle: PaperStyle;
  title: string;
  content: string;
  imageUrl?: string;
  isPinned: boolean;
  isPublic: boolean;
  reactionCounts: ReactionCounts;
  commentCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdDateLabel?: string;
  isSample?: boolean;
}

export interface CommentItem {
  id: string;
  authorUid: string;
  authorName: string;
  content: string;
  createdAt?: unknown;
  createdDateLabel?: string;
  isSample?: boolean;
}

export interface PhotoAlbum {
  id: string;
  title: string;
  description?: string;
  categoryKey: string;
  schoolYear: '10' | '11' | '12' | 'all';
  isPublic: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface PhotoMemory {
  id: string;
  albumId: string;
  albumCategory: string;
  title: string;
  caption?: string;
  imageUrl: string;
  takenDate?: string;
  location?: string;
  schoolYear: '10' | '11' | '12';
  taggedNames?: string[];
  uploadedBy: string;
  uploaderName: string;
  isPublic: boolean;
  reactionCounts: ReactionCounts;
  commentCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface VideoMemory {
  id: string;
  albumName: string;
  title: string;
  description?: string;
  sourceType: 'youtube' | 'upload';
  videoUrl: string;
  thumbnailUrl?: string;
  recordedDate?: string;
  schoolYear: '10' | '11' | '12';
  eventTag?: string;
  uploadedBy: string;
  uploaderName: string;
  isPublic: boolean;
  reactionCounts: ReactionCounts;
  commentCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface TimelineEvent {
  id: string;
  grade: '10' | '11' | '12';
  eventDate: string;
  title: string;
  description: string;
  imageUrl?: string;
  videoUrl?: string;
  participants?: string[];
  createdBy: string;
  authorName: string;
  isPublic: boolean;
  reactionCounts: ReactionCounts;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface FutureLetter {
  id: string;
  authorUid: string;
  authorName: string;
  recipientType: 'self' | 'class' | 'friend';
  recipientName: string;
  title: string;
  openDate: string;
  openAtMs: number;
  visibility: 'private' | 'class';
  hasImage: boolean;
  createdAt?: unknown;
  sampleContent?: string;
  sampleImageUrl?: string;
  isSample?: boolean;
}

export interface FutureLetterBody {
  authorUid: string;
  content: string;
  imageUrl?: string;
  createdAt?: unknown;
}

export type ClassEventType =
  | 'reunion'
  | 'birthday'
  | 'anniversary'
  | 'event'
  | 'announcement';

export interface ClassEvent {
  id: string;
  title: string;
  description?: string;
  eventDate: string;
  eventTime?: string;
  location?: string;
  eventType: ClassEventType;
  isPinned: boolean;
  isPublic: boolean;
  createdBy: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSample?: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
