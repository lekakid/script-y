import type { Feature } from '../core/feature';
import downloader from './downloader';
import feedFilter from './feed-filter';
import layout from './layout';
import shareCopy from './share-copy';

const features: Feature[] = [downloader, layout, feedFilter, shareCopy];

export default features;
