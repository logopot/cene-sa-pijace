import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Container } from 'react-bootstrap'
import { LuArrowLeft, LuBookOpen } from 'react-icons/lu'
import SEO from '../SEO/SEO.jsx'
import { SITE_URL } from '../../constants/seo.js'
import { getGuidePath } from '../../constants/routeLocales.js'
import { GUIDE_SECTIONS } from '../../constants/guide.js'
import { BackButton, PageHeader, IconWrap, Title, Intro, Section, SectionTitle, Paragraph } from '../DisclaimerPage/DisclaimerPage.styled.js'

// "How to read the prices": what the numbers on the site mean. The same text (keys
// guide.*) feeds the HTML snapshot (scripts/generate-data.mjs) and the "?" notes next to
// "Najčešća cena", "Raspon" and "Medijana" (components/TermHelp).
function GuidePage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const lang = i18n.language

  return (
    <Container>
      <SEO
        title={`${t('guide.title')} | Cene sa pijace`}
        description={t('guide.seoDescription')}
        url={`${SITE_URL}${getGuidePath(lang)}`}
        noindex={lang === 'en'}
        follow
      />
      <BackButton type="button" onClick={() => navigate('/')}>
        <LuArrowLeft />
        {t('disclaimer.back')}
      </BackButton>

      <PageHeader>
        <IconWrap>
          <LuBookOpen />
        </IconWrap>
        <Title>{t('guide.title')}</Title>
      </PageHeader>

      <Intro>{t('guide.intro')}</Intro>

      {GUIDE_SECTIONS.map(({ id, more }) => (
        <Section key={id} id={id}>
          <SectionTitle>{t(`guide.sections.${id}.title`)}</SectionTitle>
          <Paragraph>{t(`guide.sections.${id}.body`)}</Paragraph>
          {more && <Paragraph>{t(`guide.sections.${id}.more`)}</Paragraph>}
        </Section>
      ))}
    </Container>
  )
}

export default GuidePage
