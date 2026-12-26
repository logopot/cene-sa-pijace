import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Col, Container, Row } from 'react-bootstrap'
import { LuChartLine, LuSearch, LuWallet } from 'react-icons/lu'
import { getGuidePath } from '../../constants/routeLocales.js'
import { Section, Heading, StepCard, StepIcon, StepTitle, StepDescription, GuideLink } from './HowItWorks.styled.js'

const STEPS = [
  { key: 'search', icon: LuSearch },
  { key: 'compare', icon: LuChartLine },
  { key: 'buy', icon: LuWallet },
]

function HowItWorks() {
  const { t, i18n } = useTranslation()

  return (
    <Section>
      <Container>
        <Heading>{t('howItWorks.title')}</Heading>
        <Row className="g-4">
          {STEPS.map(({ key, icon: Icon }) => (
            <Col key={key} xs={12} md={4}>
              <StepCard>
                <StepIcon>
                  <Icon />
                </StepIcon>
                <StepTitle>{t(`howItWorks.steps.${key}.title`)}</StepTitle>
                <StepDescription>{t(`howItWorks.steps.${key}.description`)}</StepDescription>
              </StepCard>
            </Col>
          ))}
        </Row>
        <GuideLink as={Link} to={getGuidePath(i18n.language)}>
          {t('howItWorks.guideLink')}
        </GuideLink>
      </Container>
    </Section>
  )
}

export default HowItWorks
