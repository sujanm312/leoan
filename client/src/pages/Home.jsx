import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import SiteLayout, { useSite } from '../components/SiteLayout.jsx';
import SectionRenderer from '../components/SectionRenderer.jsx';
import { useReveal } from '../lib/useReveal.js';
import HomeStory from '../components/sections/HomeStory.jsx';

export default function Home() {
  // in production the server embeds the content in the HTML, so the page renders without waiting for the API
  const [home, setHome] = useSite();
  const [error, setError] = useState('');

  useEffect(() => {
    // the admin preview iframe asks the page to reload content after a save
    const onMsg = (e) => {
      if (e.origin !== window.location.origin) return;
      if (e.data === 'leon:reload') api.getHome().then(setHome).catch((err) => setError(err.message));
      // live preview: the admin sends its unsaved draft
      if (e.data?.type === 'leon:draft' && e.data.data?.sections) setHome(e.data.data);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useReveal([home]);
  useEffect(() => { document.title = 'LEON — Fine Jewellery in India | LE LIEN Collection'; }, []);

  if (error) return <div className="page-msg">Could not load the page: {error}</div>;
  const firstIsHero = home?.sections.find((s) => s.visible !== false)?.type === 'videoHero';

  return (
    <SiteLayout site={home} overHero={firstIsHero && home?.header.transparentOnHero}>
      {home?.sections.filter((s) => s.visible !== false).map((s, i) => (
        <SectionRenderer key={s.id} section={s} index={i} />
      ))}
      {home && <HomeStory />}
    </SiteLayout>
  );
}
