import { lightbox } from '../styles/lightbox.js';
import { tones } from '../styles/tones.js';
import { lightboxStage } from '../styles/lightbox-stage.js';
import { lightboxRest } from '../styles/lightbox-rest.js';

/** The styles of the lightbox; their order is the cascade. */
export const lightboxStyles = [
  lightbox,
  tones,
  lightboxStage,
  lightboxRest,
];
