export interface BirdAvatarDef {
  id: string;
  index: number;
  src: string;
  /** Optional Spanish species label for accessibility and search/tooltips. */
  label?: string;
  /** Marks newly added avatars (v1.0.12+) so users can browse them easily. */
  isNew?: boolean;
}

export const BIRD_AVATARS: readonly BirdAvatarDef[] = [
  { id: 'PLAYER_IMAGE_0', index: 0, src: './birds/player_image0.png', label: 'Frailecillo atlántico' },
  { id: 'PLAYER_IMAGE_1', index: 1, src: './birds/player_image1.png', label: 'Águila calva' },
  { id: 'PLAYER_IMAGE_2', index: 2, src: './birds/player_image2.png', label: 'Paloma' },
  { id: 'PLAYER_IMAGE_3', index: 3, src: './birds/player_image3.png', label: 'Milano real' },
  { id: 'PLAYER_IMAGE_4', index: 4, src: './birds/player_image4.png', label: 'Golondrina común' },
  { id: 'PLAYER_IMAGE_5', index: 5, src: './birds/player_image5.png', label: 'Arrendajo azul' },
  { id: 'PLAYER_IMAGE_6', index: 6, src: './birds/player_image6.png', label: 'Cardenal rojo' },
  { id: 'PLAYER_IMAGE_7', index: 7, src: './birds/player_image7.png', label: 'Colimbo grande' },
  { id: 'PLAYER_IMAGE_8', index: 8, src: './birds/player_image8.png', label: 'Martín pescador' },
  { id: 'PLAYER_IMAGE_9', index: 9, src: './birds/player_image9.png', label: 'Lechuza común' },
  { id: 'PLAYER_IMAGE_10', index: 10, src: './birds/player_image10.png', label: 'Cigüeña blanca' },
  { id: 'PLAYER_IMAGE_11', index: 11, src: './birds/player_image11.png', label: 'Jilguero europeo' },
  { id: 'PLAYER_IMAGE_12', index: 12, src: './birds/player_image12.png', label: 'Grajilla occidental' },
  { id: 'PLAYER_IMAGE_13', index: 13, src: './birds/player_image13.png', label: 'Tucán toco' },
  { id: 'PLAYER_IMAGE_14', index: 14, src: './birds/player_image14.png', label: 'Avestruz' },
  { id: 'PLAYER_IMAGE_15', index: 15, src: './birds/player_image15.png', label: 'Lori arcoíris' },
  { id: 'PLAYER_IMAGE_16', index: 16, src: './birds/player_image16.png', label: 'Pato mandarín' },
  { id: 'PLAYER_IMAGE_17', index: 17, src: './birds/player_image17.png', label: 'Pingüino emperador' },
  { id: 'PLAYER_IMAGE_18', index: 18, src: './birds/player_image18.png', label: 'Flamencos' },
  { id: 'PLAYER_IMAGE_19', index: 19, src: './birds/player_image19.png', label: 'Colibrí' },
  { id: 'PLAYER_IMAGE_20', index: 20, src: './birds/player_image20.webp', label: 'Gansos blancos' },
  { id: 'PLAYER_IMAGE_21', index: 21, src: './birds/player_image21.png', label: 'Guacamayo azul y amarillo' },
  { id: 'PLAYER_IMAGE_22', index: 22, src: './birds/player_image22.png', label: 'Petirrojo europeo' },
  { id: 'PLAYER_IMAGE_23', index: 23, src: './birds/player_image23.png', label: 'Pelícano blanco' },
  { id: 'PLAYER_IMAGE_24', index: 24, src: './birds/player_image24.png', label: 'Secretario' },
  { id: 'PLAYER_IMAGE_25', index: 25, src: './birds/player_image25.png', label: 'Garceta blanca' },
  { id: 'PLAYER_IMAGE_26', index: 26, src: './birds/player_image26.png', label: 'Zorzal variado' },
  { id: 'PLAYER_IMAGE_27', index: 27, src: './birds/player_image27.png', label: 'Gallo' },
  { id: 'PLAYER_IMAGE_28', index: 28, src: './birds/player_image28.png', label: 'Pato joyuyo' },
  { id: 'PLAYER_IMAGE_29', index: 29, src: './birds/player_image29.png', label: 'Pico picapinos' },
  { id: 'PLAYER_IMAGE_30', index: 30, src: './birds/player_image30.jpg', label: 'Correcaminos grande' },
  { id: 'PLAYER_IMAGE_31', index: 31, src: './birds/player_image31.jpg', label: 'Buitre leonado' },
  { id: 'PLAYER_IMAGE_32', index: 32, src: './birds/player_image32.jpg', label: 'Albatros' },
  // 24 real wildlife bird photographs added in v1.0.12 (Wikimedia Commons)
  { id: 'PLAYER_IMAGE_33', index: 33, src: './birds/player_image33.webp', label: 'Búho real', isNew: true },
  { id: 'PLAYER_IMAGE_34', index: 34, src: './birds/player_image34.webp', label: 'Abubilla', isNew: true },
  { id: 'PLAYER_IMAGE_35', index: 35, src: './birds/player_image35.webp', label: 'Abejaruco europeo', isNew: true },
  { id: 'PLAYER_IMAGE_36', index: 36, src: './birds/player_image36.webp', label: 'Pavo real', isNew: true },
  { id: 'PLAYER_IMAGE_37', index: 37, src: './birds/player_image37.webp', label: 'Cucaburra', isNew: true },
  { id: 'PLAYER_IMAGE_38', index: 38, src: './birds/player_image38.webp', label: 'Cacatúa galah', isNew: true },
  { id: 'PLAYER_IMAGE_39', index: 39, src: './birds/player_image39.webp', label: 'Carraca lila', isNew: true },
  { id: 'PLAYER_IMAGE_40', index: 40, src: './birds/player_image40.webp', label: 'Picozapato', isNew: true },
  { id: 'PLAYER_IMAGE_41', index: 41, src: './birds/player_image41.webp', label: 'Halcón peregrino', isNew: true },
  { id: 'PLAYER_IMAGE_42', index: 42, src: './birds/player_image42.webp', label: 'Cisne negro', isNew: true },
  { id: 'PLAYER_IMAGE_43', index: 43, src: './birds/player_image43.webp', label: 'Grulla de Manchuria', isNew: true },
  { id: 'PLAYER_IMAGE_44', index: 44, src: './birds/player_image44.webp', label: 'Ibis escarlata', isNew: true },
  { id: 'PLAYER_IMAGE_45', index: 45, src: './birds/player_image45.webp', label: 'Espátula rosada', isNew: true },
  { id: 'PLAYER_IMAGE_46', index: 46, src: './birds/player_image46.webp', label: 'Águila pescadora', isNew: true },
  { id: 'PLAYER_IMAGE_47', index: 47, src: './birds/player_image47.webp', label: 'Ratona australiana azul', isNew: true },
  { id: 'PLAYER_IMAGE_48', index: 48, src: './birds/player_image48.webp', label: 'Herrerillo común', isNew: true },
  { id: 'PLAYER_IMAGE_49', index: 49, src: './birds/player_image49.webp', label: 'Ampelis europeo', isNew: true },
  { id: 'PLAYER_IMAGE_50', index: 50, src: './birds/player_image50.webp', label: 'Garza azulada', isNew: true },
  { id: 'PLAYER_IMAGE_51', index: 51, src: './birds/player_image51.webp', label: 'Piquero patiazul', isNew: true },
  { id: 'PLAYER_IMAGE_52', index: 52, src: './birds/player_image52.webp', label: 'Casuario', isNew: true },
  { id: 'PLAYER_IMAGE_53', index: 53, src: './birds/player_image53.webp', label: 'Cálao bicorne', isNew: true },
  { id: 'PLAYER_IMAGE_54', index: 54, src: './birds/player_image54.webp', label: 'Cuervo grande', isNew: true },
  { id: 'PLAYER_IMAGE_55', index: 55, src: './birds/player_image55.webp', label: 'Colorín sietecolores', isNew: true },
  { id: 'PLAYER_IMAGE_56', index: 56, src: './birds/player_image56.webp', label: 'Faisán dorado', isNew: true },
] as const;

export const DEFAULT_BIRD_AVATAR_ID = 'PLAYER_IMAGE_0';

export function getBirdAvatarSrc(resourceName?: string | null): string {
  if (!resourceName) return BIRD_AVATARS[0].src;
  const found = BIRD_AVATARS.find((a) => a.id === resourceName);
  return found ? found.src : BIRD_AVATARS[0].src;
}
