import VideoHero from './sections/VideoHero.jsx';
import Banner from './sections/Banner.jsx';
import TextBlock from './sections/TextBlock.jsx';
import Services from './sections/Services.jsx';
import Newsletter from './sections/Newsletter.jsx';
import Instagram from './sections/Instagram.jsx';

const MAP = { videoHero: VideoHero, banner: Banner, text: TextBlock, services: Services, newsletter: Newsletter, instagram: Instagram };

export default function SectionRenderer({ section, index }) {
  const C = MAP[section.type];
  if (!C) return null;
  return <C s={section} index={index} />;
}
