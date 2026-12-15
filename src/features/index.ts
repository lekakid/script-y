import type { Feature } from '../core/feature';
import downloader from './downloader';
import feedFilter from './feed-filter';
import layout from './layout';

const features: Feature[] = [downloader, layout, feedFilter];

export default features;
