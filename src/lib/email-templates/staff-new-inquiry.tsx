import * as React from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  businessName?: string
  refCode?: string
  service?: string
  inArea?: boolean
  possibleEmergency?: boolean
  link?: string
}

// Deliberately excludes customer contact details and free text: staff open the record to see them.
const StaffNewInquiry = ({ businessName, refCode, service, inArea, possibleEmergency, link }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`New website inquiry ${refCode ?? ''}: ${service ?? ''}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>CYRALUNE · {businessName ?? 'Your business'}</Text>
        <Heading style={h1}>{possibleEmergency ? 'New inquiry — possible emergency' : 'New website inquiry'}</Heading>
        <Section style={box}>
          <Text style={row}><b>Reference:</b> {refCode ?? '—'}</Text>
          <Text style={row}><b>Service:</b> {service ?? '—'}</Text>
          <Text style={row}><b>Service area:</b> {inArea ? 'ZIP is in your service area' : 'ZIP is outside your service area'}</Text>
        </Section>
        {link ? <Button href={link} style={button}>Open leads</Button> : null}
        <Hr style={hr} />
        <Text style={foot}>Nothing has been booked. The customer was told the business will review the request and contact them.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: StaffNewInquiry,
  subject: (d: Record<string, any>) => `${d['possibleEmergency'] ? 'POSSIBLE EMERGENCY — ' : ''}New inquiry ${d['refCode'] ?? ''}`.slice(0, 150),
  displayName: 'Staff new inquiry',
  previewData: { businessName: 'Demo Air HVAC', refCode: 'L-WEB-1A2B3C', service: 'AC repair', inArea: true, possibleEmergency: false, link: 'https://cyralune.app/leads' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif', color: '#1c1917' }
const container = { padding: '28px 24px', maxWidth: '560px' }
const brand = { fontSize: '12px', letterSpacing: '0.08em', color: '#78716c', margin: '0 0 8px' }
const h1 = { fontSize: '20px', margin: '0 0 16px', color: '#1c1917' }
const box = { border: '1px solid #e7e5e4', borderRadius: '8px', padding: '12px 16px' }
const row = { fontSize: '14px', margin: '4px 0' }
const button = { backgroundColor: '#ea580c', color: '#ffffff', padding: '10px 18px', borderRadius: '6px', fontSize: '14px', textDecoration: 'none' }
const hr = { borderColor: '#e7e5e4', margin: '24px 0 12px' }
const foot = { fontSize: '12px', color: '#78716c' }
