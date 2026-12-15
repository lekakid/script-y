import type { Feature } from '../core/feature';
import convenience from './convenience';
import downloader from './downloader';
import feedFilter from './feed-filter';
import layout from './layout';

const features: Feature[] = [downloader, layout, feedFilter, convenience];

export default features;
