import type { Feature } from '@/core/feature';
import convenience from './convenience';
import downloader from './downloader';
import emojiGlyph from './emoji-glyph';
import feedFilter from './feed-filter';
import layout from './layout';

const features: Feature[] = [downloader, layout, feedFilter, convenience, emojiGlyph];

export default features;
