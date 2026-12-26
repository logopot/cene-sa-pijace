import { useTranslation } from 'react-i18next'
import { Container } from 'react-bootstrap'
import { LuBookOpen, LuChartLine, LuSearch, LuWallet } from 'react-icons/lu'
import { getGuidePath } from '../../constants/routeLocales.js'
import { Section, Heading, Steps, StepCard, StepIcon, StepTitle, StepBody, StepDescription, StepLink } from './HowItWorks.styled.js'

// The fourth tile leads to the guide ("Kako čitati cene"); the others are steps without a link.
const STEPS = [
  { key: 'search', icon: LuSearch },
  { key: 'compare', icon: LuChartLine },
  { key: 'buy', icon: LuWallet },
  { key: 'guide', icon: LuBookOpen, guide: true },
]

function HowItWorks() {
  const { t, i18n } = useTranslation()

  return (
    <Section>
      <Container>
        <Heading>{t('howItWorks.title')}</Heading>
        <Steps>
          {STEPS.map(({ key, icon: Icon, guide }) => {
            const title = t(`howItWorks.steps.${key}.title`)
            return (
              <StepCard key={key}>
                <StepIcon>
                  <Icon />
                </StepIcon>
                <StepTitle>{title}</StepTitle>
                <StepBody>
                  <StepDescription>{t(`howItWorks.steps.${key}.description`)}</StepDescription>
                  {guide && (
                    <StepLink to={getGuidePath(i18n.language)} aria-label={t('howItWorks.readMoreAria', { title })}>
                      {t('howItWorks.readMore')}
                    </StepLink>
                  )}
                </StepBody>
              </StepCard>
            )
          })}
        </Steps>
      </Container>
    </Section>
  )
}

export default HowItWorks
