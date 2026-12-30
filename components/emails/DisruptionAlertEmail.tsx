import {
    Body,
    Button,
    Container,
    Head,
    Heading,
    Hr,
    Html,
    Preview,
    Section,
    Text,
} from '@react-email/components';
import { emailCopy, type ClaimRuleType } from '@/lib/email/emailCopy';
import type { AppLocale } from '@/lib/i18n/appLocale';

interface DisruptionAlertEmailProps {
    flightNumber: string;
    claimLink: string;
    claimRuleType?: ClaimRuleType;
    locale?: AppLocale;
}

export function DisruptionAlertEmail({
    flightNumber,
    claimLink,
    claimRuleType,
    locale = 'en',
}: DisruptionAlertEmailProps) {
    const c = emailCopy(locale).claim;
    const all = c.content(flightNumber);
    const content = all[claimRuleType ?? 'COMPENSATION_DELAYED'] ?? all.COMPENSATION_DELAYED;

    return (
        <Html lang={locale}>
            <Head />
            <Preview>{content.preview}</Preview>
            <Body style={main}>
                <Container style={container}>
                    <Section style={badge}>
                        <Text style={badgeText}>{c.badge}</Text>
                    </Section>

                    <Heading style={heading}>{content.heading}</Heading>

                    <Text style={paragraph}>{c.intro}</Text>

                    <Section style={alertBox}>
                        <Text style={alertTitle}>{content.alertTitle}</Text>
                        <Text style={alertBody}>{content.alertBody}</Text>
                    </Section>

                    <Section style={ctaSection}>
                        <Button style={button} href={claimLink}>
                            {content.cta}
                        </Button>
                    </Section>

                    <Text style={paragraphSecondary}>{content.support}</Text>

                    <Hr style={hr} />

                    <Text style={footer}>
                        {c.fallback}
                        <br />
                        <a href={claimLink} style={footerLink}>{claimLink}</a>
                    </Text>
                </Container>
            </Body>
        </Html>
    );
}

export default DisruptionAlertEmail;

const main = {
    backgroundColor: '#f5f7fb',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
};

const container = {
    backgroundColor: '#ffffff',
    margin: '0 auto',
    padding: '32px',
    maxWidth: '520px',
    borderRadius: '20px',
    border: '1px solid #e2e8f0',
};

const badge = {
    display: 'inline-block',
    backgroundColor: '#fef3c7',
    borderRadius: '999px',
    padding: '6px 14px',
    marginBottom: '16px',
};

const badgeText = {
    color: '#92400e',
    fontSize: '12px',
    fontWeight: 700,
    margin: 0,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
};

const heading = {
    fontSize: '24px',
    fontWeight: 800,
    color: '#0f172a',
    margin: '0 0 14px',
};

const paragraph = {
    fontSize: '15px',
    lineHeight: '24px',
    color: '#334155',
};

const alertBox = {
    backgroundColor: '#fffbeb',
    border: '1px solid #fde68a',
    borderRadius: '14px',
    padding: '14px 16px',
    margin: '20px 0',
};

const alertTitle = {
    margin: '0 0 8px',
    color: '#78350f',
    fontWeight: 700,
    fontSize: '14px',
};

const alertBody = {
    margin: 0,
    color: '#92400e',
    fontSize: '14px',
    lineHeight: '22px',
};

const ctaSection = {
    textAlign: 'center' as const,
    margin: '24px 0',
};

const button = {
    backgroundColor: '#0f172a',
    borderRadius: '12px',
    color: '#ffffff',
    fontSize: '15px',
    fontWeight: 700,
    textDecoration: 'none',
    textAlign: 'center' as const,
    padding: '14px 24px',
    display: 'inline-block',
};

const paragraphSecondary = {
    fontSize: '14px',
    lineHeight: '22px',
    color: '#475569',
};

const hr = {
    borderColor: '#e2e8f0',
    margin: '22px 0',
};

const footer = {
    fontSize: '12px',
    color: '#94a3b8',
    lineHeight: '20px',
};

const footerLink = {
    color: '#0f172a',
    wordBreak: 'break-all' as const,
};

