import { StyledTitle, Eyebrow, Cta } from '../StyledText.jsx';

export default function TextBlock({ s }) {
  return (
    <section className="textblock" style={{ background: s.background || undefined }} data-reveal>
      <Eyebrow>{s.eyebrow}</Eyebrow>
      <StyledTitle text={s.title} accent={s.titleAccent} />
      {s.text && <p className="textblock__text">{s.text}</p>}
      <Cta label={s.ctaLabel} link={s.ctaLink} variant="dark" />
    </section>
  );
}
