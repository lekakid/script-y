import type { Feature } from '../core/feature';
import downloader from './downloader';
import layout from './layout';

const features: Feature[] = [downloader, layout];

export default features;
