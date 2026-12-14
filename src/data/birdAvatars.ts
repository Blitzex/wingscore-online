export interface BirdAvatarDef {
  id: string;
  index: number;
  src: string;
}

export const BIRD_AVATARS: readonly BirdAvatarDef[] = [
  { id: 'PLAYER_IMAGE_0', index: 0, src: './birds/player_image0.png' },
  { id: 'PLAYER_IMAGE_1', index: 1, src: './birds/player_image1.png' },
  { id: 'PLAYER_IMAGE_2', index: 2, src: './birds/player_image2.png' },
  { id: 'PLAYER_IMAGE_3', index: 3, src: './birds/player_image3.png' },
  { id: 'PLAYER_IMAGE_4', index: 4, src: './birds/player_image4.png' },
  { id: 'PLAYER_IMAGE_5', index: 5, src: './birds/player_image5.png' },
  { id: 'PLAYER_IMAGE_6', index: 6, src: './birds/player_image6.png' },
  { id: 'PLAYER_IMAGE_7', index: 7, src: './birds/player_image7.png' },
  { id: 'PLAYER_IMAGE_8', index: 8, src: './birds/player_image8.png' },
  { id: 'PLAYER_IMAGE_9', index: 9, src: './birds/player_image9.png' },
  { id: 'PLAYER_IMAGE_10', index: 10, src: './birds/player_image10.png' },
  { id: 'PLAYER_IMAGE_11', index: 11, src: './birds/player_image11.png' },
  { id: 'PLAYER_IMAGE_12', index: 12, src: './birds/player_image12.png' },
  { id: 'PLAYER_IMAGE_13', index: 13, src: './birds/player_image13.png' },
  { id: 'PLAYER_IMAGE_14', index: 14, src: './birds/player_image14.png' },
  { id: 'PLAYER_IMAGE_15', index: 15, src: './birds/player_image15.png' },
  { id: 'PLAYER_IMAGE_16', index: 16, src: './birds/player_image16.png' },
  { id: 'PLAYER_IMAGE_17', index: 17, src: './birds/player_image17.png' },
  { id: 'PLAYER_IMAGE_18', index: 18, src: './birds/player_image18.png' },
  { id: 'PLAYER_IMAGE_19', index: 19, src: './birds/player_image19.png' },
  { id: 'PLAYER_IMAGE_20', index: 20, src: './birds/player_image20.webp' },
  { id: 'PLAYER_IMAGE_21', index: 21, src: './birds/player_image21.png' },
  { id: 'PLAYER_IMAGE_22', index: 22, src: './birds/player_image22.png' },
  { id: 'PLAYER_IMAGE_23', index: 23, src: './birds/player_image23.png' },
  { id: 'PLAYER_IMAGE_24', index: 24, src: './birds/player_image24.png' },
  { id: 'PLAYER_IMAGE_25', index: 25, src: './birds/player_image25.png' },
  { id: 'PLAYER_IMAGE_26', index: 26, src: './birds/player_image26.png' },
  { id: 'PLAYER_IMAGE_27', index: 27, src: './birds/player_image27.png' },
  { id: 'PLAYER_IMAGE_28', index: 28, src: './birds/player_image28.png' },
  { id: 'PLAYER_IMAGE_29', index: 29, src: './birds/player_image29.png' },
  { id: 'PLAYER_IMAGE_30', index: 30, src: './birds/player_image30.jpg' },
  { id: 'PLAYER_IMAGE_31', index: 31, src: './birds/player_image31.jpg' },
  { id: 'PLAYER_IMAGE_32', index: 32, src: './birds/player_image32.jpg' },
] as const;

export const DEFAULT_BIRD_AVATAR_ID = 'PLAYER_IMAGE_0';

export function getBirdAvatarSrc(resourceName?: string | null): string {
  if (!resourceName) return BIRD_AVATARS[0].src;
  const found = BIRD_AVATARS.find((a) => a.id === resourceName);
  return found ? found.src : BIRD_AVATARS[0].src;
}
